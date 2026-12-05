import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { z } from 'zod'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type {
  ManagedDataAccountProvider,
  ManagedDataAccountsState
} from '../../shared/agent-accounts/managed-account-types'
import {
  captureManagedDataAccountOriginalEnvironment,
  restoreManagedDataAccountEnvironment
} from '../../shared/agent-launch/environment/managed-data-account-environment'

const MAX_INLINE_AUTH_BASELINES = 64
const MAX_INLINE_AUTH_BYTES = 64 * 1024

type InlineAuthBaseline = { value: string; selections: Set<string> }

const stateSchema = z.object({
  accounts: z
    .array(
      z.object({
        id: z.uuid(),
        label: z.string().min(1).max(120),
        integrations: z.array(z.string()).max(64),
        createdAt: z.number()
      })
    )
    .max(64),
  activeAccountId: z.uuid().nullable()
})

export class ManagedDataAccountService {
  private readonly inlineAuthBaselines = new Map<string, InlineAuthBaseline>()

  constructor(private readonly root: string) {}

  list(provider: ManagedDataAccountProvider): ManagedDataAccountsState {
    const path = join(this.root, provider, 'accounts.json')
    if (!existsSync(path)) {
      return { accounts: [], activeAccountId: null }
    }
    return this.readState(path)
  }

  launchEnvironment(provider: ManagedDataAccountProvider): Record<string, string> {
    const state = this.list(provider)
    if (!state.activeAccountId) {
      return {}
    }
    return this.environmentForAccount(provider, state.activeAccountId)
  }

  transcriptEnvironments(provider: ManagedDataAccountProvider): Record<string, string>[] {
    const state = this.list(provider)
    const selected = state.accounts.filter((account) => account.id === state.activeAccountId)
    const others = state.accounts.filter((account) => account.id !== state.activeAccountId)
    return [...selected, ...others].map((account) =>
      this.environmentForAccount(provider, account.id, state)
    )
  }

  captureOriginalEnvironment(
    environment: Record<string, string>,
    selected: Record<string, string>
  ): void {
    const value = environment.OPENCODE_AUTH_CONTENT
    let reference: string | undefined
    if (value && selected.OPENCODE_AUTH_CONTENT === '') {
      if (Buffer.byteLength(value, 'utf8') > MAX_INLINE_AUTH_BYTES) {
        throw new Error('Inline authentication exceeds the managed launch limit.')
      }
      const selection = JSON.stringify([selected.XDG_DATA_HOME, selected.XDG_STATE_HOME])
      const existing = [...this.inlineAuthBaselines].find(([, entry]) => entry.value === value)
      if (existing) {
        const [id, entry] = existing
        if (
          !entry.selections.has(selection) &&
          entry.selections.size >= MAX_INLINE_AUTH_BASELINES
        ) {
          throw new Error('Managed inline authentication context limit reached.')
        }
        entry.selections.add(selection)
        reference = id
      } else {
        if (this.inlineAuthBaselines.size >= MAX_INLINE_AUTH_BASELINES) {
          throw new Error('Managed inline authentication baseline limit reached.')
        }
        reference = randomUUID()
        this.inlineAuthBaselines.set(reference, { value, selections: new Set([selection]) })
      }
    }
    captureManagedDataAccountOriginalEnvironment(environment, reference)
  }

  restoreOriginalEnvironment(environment: Record<string, string | undefined>): void {
    // Restoring copied references requires the original overlay captured by this service.
    const selection = JSON.stringify([
      environment.ORCA_DATA_ACCOUNT_DATA_HOME,
      environment.ORCA_DATA_ACCOUNT_STATE_HOME
    ])
    const ownsSelection =
      environment.ORCA_DATA_ACCOUNT_PROVIDER === 'opencode' &&
      environment.OPENCODE_AUTH_CONTENT === '' &&
      environment.OPENCODE_DB === 'opencode.db' &&
      environment.XDG_DATA_HOME === environment.ORCA_DATA_ACCOUNT_DATA_HOME &&
      environment.XDG_STATE_HOME === environment.ORCA_DATA_ACCOUNT_STATE_HOME
    restoreManagedDataAccountEnvironment(environment, true, (reference) => {
      const baseline = this.inlineAuthBaselines.get(reference)
      return ownsSelection && baseline?.selections.has(selection) ? baseline.value : undefined
    })
  }

  clearInlineAuthBaselines(): void {
    this.inlineAuthBaselines.clear()
  }

  environmentForAccount(
    provider: ManagedDataAccountProvider,
    accountId: string,
    state = this.list(provider)
  ): Record<string, string> {
    const { directory } = this.requireAccount(provider, accountId, state)
    return {
      XDG_DATA_HOME: join(directory, 'data'),
      XDG_STATE_HOME: join(directory, 'state'),
      ...(provider === 'opencode' ? { OPENCODE_DB: 'opencode.db', OPENCODE_AUTH_CONTENT: '' } : {})
    }
  }

  private requireAccount(
    provider: ManagedDataAccountProvider,
    id: string,
    state = this.list(provider)
  ): { id: string; directory: string } {
    const account = state.accounts.find((entry) => entry.id.toLowerCase() === id.toLowerCase())
    if (!account) {
      throw new Error('Managed account not found.')
    }
    const directory = join(this.root, provider, account.id.toLowerCase())
    this.assertOwned(directory)
    return { id: account.id, directory }
  }

  private readState(path: string): ManagedDataAccountsState {
    this.assertOwned(path)
    return stateSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
  }

  private assertOwned(path: string): void {
    if (
      lstatSync(this.root).isSymbolicLink() ||
      lstatSync(path).isSymbolicLink() ||
      !realpathSync(path).startsWith(realpathSync(this.root) + sep)
    ) {
      throw new Error('Managed account path is outside Orca account storage.')
    }
  }
}

let instance: { root: string; service: ManagedDataAccountService } | undefined
let shutdownHookInstalled = false

export function getManagedDataAccountService(): ManagedDataAccountService {
  const root = resolve(getAppEnvironment().getPath('userData'), 'managed-data-accounts')
  if (instance?.root !== root) {
    instance?.service.clearInlineAuthBaselines()
    instance = { root, service: new ManagedDataAccountService(root) }
  }
  if (!shutdownHookInstalled) {
    getAppEnvironment().onWillQuit(() => {
      instance?.service.clearInlineAuthBaselines()
      instance = undefined
    })
    shutdownHookInstalled = true
  }
  return instance.service
}
