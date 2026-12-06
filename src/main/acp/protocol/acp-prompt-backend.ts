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
  private legacyBackend: Backend
  private configBackend: Backend

  constructor(private readonly auth: PromptAuth) {}

  open(started: AcpSessionStarted): void {
    this.sessionId = started.sessionId
    const modelId = started.response.models?.currentModelId
    this.legacyBackend = modelId ? this.auth.backendOfModel(modelId) : undefined
    this.configBackend = undefined
    this.observeConfig(started.response.configOptions)
  }

  observeConfig(options: SessionConfigOption[] | null | undefined): void {
    const backends = options?.map((option) =>
      option.type === 'select' && isAcpModelOption(option)
        ? this.auth.backendOfModel(option.currentValue)
        : undefined
    )
    // Without backend metadata a later update cannot clear an earlier foreign report.
    if (backends?.includes('foreign')) {
      this.configBackend = 'foreign'
    } else if (backends?.includes('allowed')) {
      this.configBackend = 'allowed'
    }
  }

  onSessionEvent = (event: AcpSessionEvent): void => {
    if (event.kind === 'known' && event.notification.sessionId === this.sessionId) {
      const { update } = event.notification
      if (update.sessionUpdate === 'config_option_update') {
        this.observeConfig(update.configOptions)
      }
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
