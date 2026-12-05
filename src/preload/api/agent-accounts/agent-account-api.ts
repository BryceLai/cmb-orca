import type { CodexConfigSyncStatus } from '../../../shared/agent-accounts/codex/codex-config-sync-types'

export type CodexConfigSyncApi = {
  status: () => Promise<CodexConfigSyncStatus>
}
