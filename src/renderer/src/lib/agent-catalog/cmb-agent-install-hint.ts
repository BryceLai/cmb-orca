import type { Translate } from '@/i18n/use-translate'
import { AGENT_SESSION_FAILURE_COPY } from '../../../../shared/agent-session/failures/agent-session-failure-copy'
import { KIMI_OFFLINE_INSTALL_GUIDANCE } from '../../../../shared/agent-launch/installation/kimi-offline-install'
import { qwenCodeOfflineInstallText } from './qwen-code-offline-install-text'

export function cmbAgentInstallHint(
  agent: string,
  t: Translate,
  nativeLocal = true
): string | undefined {
  const platform = typeof window === 'undefined' ? undefined : window.api?.platform?.get?.()
  if (!nativeLocal || platform?.platform !== 'win32' || platform.arch !== 'x64') {
    return undefined
  }
  switch (agent) {
    case 'pi':
      return t(
        'agentPicker.cmbPiInstallHint',
        'Get the Pi Windows x64 offline package from the CMB internal software channel. Extract it, run Install-Pi.ps1 in PowerShell, then fully quit and reopen Orca.'
      )
    case 'qwen-code':
      return qwenCodeOfflineInstallText(t)
    case 'kimi':
      return KIMI_OFFLINE_INSTALL_GUIDANCE
    case 'dsh':
      return t('agentPicker.dshOfflineInstall', AGENT_SESSION_FAILURE_COPY.dshOfflineInstall)
  }
  return undefined
}
