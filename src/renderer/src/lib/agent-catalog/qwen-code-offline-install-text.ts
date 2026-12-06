import type { Translate } from '@/i18n/use-translate'
import { AGENT_SESSION_FAILURE_COPY } from '../../../../shared/agent-session/failures/agent-session-failure-copy'

export function qwenCodeOfflineInstallText(t: Translate): string {
  return t(
    'components.native-chat.failureWords.qwenCodeOfflineInstall',
    AGENT_SESSION_FAILURE_COPY.qwenCodeOfflineInstall
  )
}
