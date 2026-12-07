import { BACKGROUND_PUBLIC_REQUESTS_ENABLED } from '../../../../shared/orca-profiles/background-public-requests-enabled'
import { addWslEnvKeys } from '../../../../shared/shell/wsl/wsl-env'

const CMB_GH_NETWORK_ENV = {
  GH_TELEMETRY: 'false',
  GH_NO_UPDATE_NOTIFIER: '1',
  GH_NO_EXTENSION_UPDATE_NOTIFIER: '1'
}

export function nonInteractiveGhEnv(
  env: NodeJS.ProcessEnv = process.env,
  forWsl = false
): NodeJS.ProcessEnv {
  const child: NodeJS.ProcessEnv = {
    ...env,
    GH_PROMPT_DISABLED: env.GH_PROMPT_DISABLED ?? '1',
    // Detached gh telemetry can also flash a console on Windows.
    GH_TELEMETRY: env.GH_TELEMETRY ?? 'false',
    ...(BACKGROUND_PUBLIC_REQUESTS_ENABLED ? {} : CMB_GH_NETWORK_ENV)
  }
  if (forWsl && !BACKGROUND_PUBLIC_REQUESTS_ENABLED) {
    const policyKeys = Object.keys(CMB_GH_NETWORK_ENV)
    child.WSLENV = (child.WSLENV ?? process.env.WSLENV ?? '')
      .split(':')
      .filter((entry) => !policyKeys.includes(entry.split('/')[0]))
      .join(':')
    addWslEnvKeys(
      child,
      policyKeys.map((key) => `${key}/u`)
    )
  }
  return child
}
