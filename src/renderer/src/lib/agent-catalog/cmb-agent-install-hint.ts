import { getRendererAppPlatform } from '@/app-shell/platform/renderer-app-platform'
import type { Translate } from '@/i18n/use-translate'

export function cmbAgentInstallHint(agent: string, t: Translate): string | undefined {
  if (agent === 'pi' && getRendererAppPlatform() === 'win32') {
    return t(
      'agentPicker.cmbPiInstallHint',
      'Get the Pi Windows x64 offline package from the CMB internal software channel. Extract it, run Install-Pi.ps1 in PowerShell, then fully quit and reopen Orca.'
    )
  }
  return undefined
}
