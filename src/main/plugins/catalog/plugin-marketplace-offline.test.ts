import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import {
  OFFICIAL_MARKETPLACE_GIT_SOURCE,
  pluginMarketplaceListingSchema
} from '../../../shared/plugins/catalog/plugin-marketplace'
import { PluginMarketplaceInstaller } from './plugin-marketplace-installer'
import { PluginMarketplaceService } from './plugin-marketplace-service'
import { PluginMarketplaceStore } from './plugin-marketplace-store'

it('does not use a saved marketplace for discovery, downloads or refresh in offline mode', async () => {
  const pluginsDataDir = await mkdtemp(join(tmpdir(), 'orca-offline-marketplace-'))
  try {
    const store = new PluginMarketplaceStore(pluginsDataDir)
    const source = await store.addSource(OFFICIAL_MARKETPLACE_GIT_SOURCE)
    const pluginKey = 'acme.notes'
    await store.writeSnapshot({
      source,
      marketplaceCommit: 'a'.repeat(40),
      marketplace: pluginMarketplaceListingSchema.parse({
        name: 'Notes',
        owner: 'acme',
        plugins: [{ id: pluginKey, source: OFFICIAL_MARKETPLACE_GIT_SOURCE, categories: [] }]
      })
    })
    const attemptedRequests: string[] = []
    const marketplace = new PluginMarketplaceService({
      pluginsDataDir,
      store,
      networkEnabled: false,
      fetcher: async ({ source: { url } }) => {
        attemptedRequests.push(url)
        throw new Error('Unexpected catalog request')
      }
    })
    const installer = new PluginMarketplaceInstaller({
      marketplace,
      userDataPath: pluginsDataDir,
      hostVersion: '2.0.0',
      revokeConsent: async () => {}
    })
    await expect(marketplace.seedOfficialSource()).rejects.toThrow('CMB')
    await marketplace.seedCommunitySource()
    await expect(marketplace.listSources()).resolves.toEqual([])
    await expect(marketplace.listPlugins()).resolves.toEqual([])
    await expect(marketplace.refreshAll()).resolves.toEqual([])
    await expect(marketplace.refreshSource(source.id)).rejects.toThrow('CMB')
    await expect(marketplace.addSource(source.source)).rejects.toThrow('CMB')
    await expect(installer.preview(source.id, pluginKey)).rejects.toThrow('is not listed')
    expect(attemptedRequests).toEqual([])
    expect(await store.listSources()).toEqual([source])
  } finally {
    await rm(pluginsDataDir, { recursive: true, force: true })
  }
})
