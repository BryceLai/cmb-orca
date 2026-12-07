import type { AcpDialect } from '../acp-dialects/acp-dialect'
import type { AcpSessionRuntimeOptions } from './acp-session-runtime-options'
import type {
  SessionConfigOption,
  SetSessionConfigOptionResponse
} from '../generated/acp-protocol.generated'
import { isAcpModelOption } from '../options/acp-select-choices'
import type { AcpSessionEvent } from './acp-session-events'
import type { AcpSessionStarted } from './acp-session-setup'

type PromptAuth = NonNullable<NonNullable<AcpDialect['sessionModelPolicy']>['promptAuth']>
type Backend = ReturnType<PromptAuth['backendOfModel']>

/** Reads wire state before it is filtered for the model picker. */
export class AcpPromptBackend {
  private sessionId?: string
  private openingBackends?: Map<string, Backend>
  private legacyBackend: Backend
  private configBackend: Backend

  constructor(private readonly auth: PromptAuth) {}

  beginOpen(): void {
    this.openingBackends = new Map()
  }

  discardOpeningUpdates(): void {
    this.openingBackends = undefined
  }

  open(started: AcpSessionStarted): void {
    this.sessionId = started.sessionId
    const modelId = started.response.models?.currentModelId
    this.legacyBackend = modelId ? this.auth.backendOfModel(modelId) : undefined
    this.configBackend = this.openingBackends?.get(started.sessionId)
    this.discardOpeningUpdates()
    this.observeConfig(started.response.configOptions)
  }

  private configBackendOf(options: SessionConfigOption[] | null | undefined): Backend {
    const backends = options?.map((option) =>
      option.type === 'select' && isAcpModelOption(option)
        ? this.auth.backendOfModel(option.currentValue)
        : undefined
    )
    if (backends?.includes('foreign')) {
      return 'foreign'
    }
    return backends?.includes('allowed') ? 'allowed' : undefined
  }

  private observeConfig(options: SessionConfigOption[] | null | undefined): void {
    // Without backend metadata a later update cannot clear an earlier foreign report.
    this.configBackend = this.configBackendOf(options) ?? this.configBackend
  }

  onSessionEvent = (event: AcpSessionEvent): void => {
    if (event.kind !== 'known') {
      return
    }
    const { sessionId, update } = event.notification
    if (update.sessionUpdate !== 'config_option_update') {
      return
    }
    const backend = this.configBackendOf(update.configOptions)
    if (backend === undefined) {
      return
    }
    if (this.sessionId === sessionId) {
      this.configBackend = backend
    } else {
      this.openingBackends?.set(sessionId, backend)
    }
  }

  observeConfigReply =
    (received?: (reply: SetSessionConfigOptionResponse) => void) =>
    (reply: SetSessionConfigOptionResponse): void => {
      this.observeConfig(reply.configOptions)
      received?.(reply)
    }

  diagnostic(): string | undefined {
    return this.configBackend === 'foreign' || this.legacyBackend === 'foreign'
      ? this.auth.diagnostic
      : undefined
  }
}

export function createAcpPromptBackend(
  options: AcpSessionRuntimeOptions,
  listeners: Set<(event: AcpSessionEvent) => void>
): AcpPromptBackend | undefined {
  const auth = options.sessionModelPolicy?.promptAuth
  if (!auth) {
    return undefined
  }
  const backend = new AcpPromptBackend(auth)
  listeners.add(backend.onSessionEvent)
  return backend
}
