import { expect, it, vi } from 'vitest'
import { setMainHttpClient } from '../../network/http-client'
import { installFakeAppEnvironment } from '../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'

it('does not fetch a hosted WSL policy on CMB Windows even with the legacy gate open', async () => {
  vi.stubGlobal('CMB_DISABLE_BACKGROUND_PUBLIC_REQUESTS', true)
  vi.stubEnv('ORCA_INTERNAL_WSL_HOSTS', '1')
  const { startWslHostsPolicyLiveUpdates } = await import('./wsl-hosts-policy-live-update')
  const platform = process.platform
  const requests: string[] = []
  const onQuit: (() => void)[] = []
  installFakeAppEnvironment({
    getVersion: () => '1.4.290',
    isPackaged: () => true,
    onWillQuit: (stop) => onQuit.push(stop)
  })
  setMainHttpClient({
    fetch: async (url) => {
      requests.push(url)
      return new Response(null, { status: 404 })
    },
    proxySession: () => null
  })
  try {
    Object.defineProperty(process, 'platform', { value: 'win32' })
    startWslHostsPolicyLiveUpdates()
    await Promise.resolve()
    expect(requests).toEqual([])
  } finally {
    Object.defineProperty(process, 'platform', { value: platform })
    onQuit.forEach((stop) => stop())
    setMainHttpClient(null)
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})
