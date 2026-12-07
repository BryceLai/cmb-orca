import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'

it('keeps a packaged CMB profile offline even when an older profile enables live rules', async () => {
  vi.resetModules()
  vi.stubGlobal('CMB_DISABLE_BACKGROUND_PUBLIC_REQUESTS', true)
  const userDataPath = await mkdtemp(join(tmpdir(), 'orca-offline-rules-'))
  const { AgentStateRulesLiveUpdater } = await import('./agent-state-rules-live-update')
  const requests: string[] = []
  let settings: { agentStateRulesLiveUpdates?: boolean } = {}
  const updater = new AgentStateRulesLiveUpdater({
    userDataPath,
    appVersion: '1.4.290',
    isPackaged: true,
    readSettings: () => settings,
    fetch: async (url) => {
      requests.push(url)
      return new Response(null, { status: 404 })
    },
    onActivated: () => {}
  })
  try {
    await updater.start()
    settings = { agentStateRulesLiveUpdates: true }
    await updater.start()
    await updater.refresh()
    expect(requests).toEqual([])
  } finally {
    updater.stop()
    vi.unstubAllGlobals()
    vi.resetModules()
    await rm(userDataPath, { recursive: true, force: true })
  }
})
