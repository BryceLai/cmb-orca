import type {
  PluginBlockNotice,
  PluginKillListEntry
} from '../../../shared/plugins/catalog/plugin-kill-list'
import type { OrcaCloudCapabilities } from '../../../shared/orca-profiles/orca-cloud-capabilities'
import type { PluginImageCache } from '../media/plugin-image-cache'
import type { PluginMarketplaceFetchResult } from './plugin-marketplace-fetch'
import type {
  PluginMarketplaceRegisteredSource,
  PluginMarketplaceStore
} from './plugin-marketplace-store'

export type MarketplaceFetcher = (
  source: PluginMarketplaceRegisteredSource
) => Promise<PluginMarketplaceFetchResult>

export type MarketplaceBlockLookup = (
  pluginKey: string
) => (PluginKillListEntry & PluginBlockNotice) | null

export type PluginMarketplaceServiceOptions = {
  pluginsDataDir: string
  networkEnabled?: boolean
  fetcher?: MarketplaceFetcher
  store?: PluginMarketplaceStore
  getKillListEntry?: MarketplaceBlockLookup
  /** Picks which of an entry's releases to offer; without it the newest is offered. */
  hostVersion?: string
  imageCache?: PluginImageCache
  getTeamCapabilities?: () => OrcaCloudCapabilities | undefined
}
