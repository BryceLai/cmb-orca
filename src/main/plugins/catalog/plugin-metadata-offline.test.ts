import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { CMB_PLUGIN_NETWORK_ENABLED } from '../../../shared/plugins/catalog/cmb-plugin-network-policy'
import { PluginInstallStatsService } from './plugin-install-stats-service'
import { PluginKillListService } from './plugin-kill-list-service'
import { PluginKillListStore } from './plugin-kill-list-store'

it('continues to enforce cached safety entries and read cached counts without fetching', async () => {
  const pluginsDataDir = await mkdtemp(join(tmpdir(), 'orca-offline-plugin-metadata-'))
  const store = new PluginKillListStore(pluginsDataDir)
  const attemptedRequests: string[] = []
  const safety = new PluginKillListService({
    pluginsDataDir,
    store,
    networkEnabled: CMB_PLUGIN_NETWORK_ENABLED,
    fetcher: async () => {
      attemptedRequests.push('safety list')
      throw new Error('Unexpected safety-list request')
    }
  })
  const stats = new PluginInstallStatsService({
    pluginsDataDir,
    isFetchAllowed: () => CMB_PLUGIN_NETWORK_ENABLED,
    now: () => Date.parse('2030-01-01T00:00:00Z'),
    fetcher: async () => {
      attemptedRequests.push('install counts')
      throw new Error('Unexpected stats request')
    }
  })
  try {
    const cached = {
      version: 1 as const,
      generatedAt: '2025-01-01T00:00:00Z',
      plugins: [{ pluginKey: 'acme.blocked', reason: 'Revoked release' }]
    }
    await store.write(cached)
    await writeFile(
      join(pluginsDataDir, 'plugin-install-stats.json'),
      '{"schemaVersion":1,"generatedAt":"2025-01-01T00:00:00Z","plugins":{"acme.notes":{"installs":42}}}'
    )
    await safety.initialize()
    await expect(safety.refresh()).resolves.toMatchObject({
      generatedAt: '2025-01-01T00:00:00Z',
      plugins: [{ pluginKey: 'acme.blocked' }]
    })
    expect(safety.reason('acme.blocked')).toBe('Revoked release')
    await expect(stats.getInstallCounts()).resolves.toEqual({ 'acme.notes': 42 })
    await stats.settled()
    expect(attemptedRequests).toEqual([])
  } finally {
    safety.dispose()
    await rm(pluginsDataDir, { recursive: true, force: true })
  }
})
