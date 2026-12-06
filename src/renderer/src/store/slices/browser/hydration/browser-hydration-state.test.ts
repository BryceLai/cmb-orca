import { describe, expect, it } from 'vitest'
import type { WorkspaceSessionState } from '../../../../../../shared/workspace-session/workspace-session-state-types'
import { projectHydratedBrowserSession } from './browser-hydration-state'

const WT = 'repo-1::/work/one'

function savedTab(id: string, clientHost?: { browserHostClientId: string; desktopOnly?: true }) {
  return {
    id,
    worktreeId: WT,
    url: 'https://example.test/',
    title: id,
    loading: false,
    faviconUrl: null,
    canGoBack: false,
    canGoForward: false,
    loadError: null,
    createdAt: 1,
    ...(clientHost ? { clientHost: { ...clientHost, savedAt: 1 } } : {})
  }
}

describe('restoring a session a server saved for its paired desktops', () => {
  it('drops the tabs those desktops host, so this window draws no blank tab for them', () => {
    const session: WorkspaceSessionState = {
      activeRepoId: null,
      activeWorktreeId: null,
      activeTabId: null,
      tabsByWorktree: {},
      terminalLayoutsByTabId: {},
      browserTabsByWorktree: {
        [WT]: [
          savedTab('own'),
          savedTab('hosted', { browserHostClientId: 'host-b' }),
          savedTab('desktop-only', { browserHostClientId: 'host-a', desktopOnly: true })
        ]
      }
    }
    const state = {
      activeWorktreeId: null,
      activeTabType: 'terminal' as const,
      activeTabTypeByWorktree: {},
      openFiles: [],
      tabsByWorktree: {}
    }
    const restored = projectHydratedBrowserSession(state, session, new Set([WT]), {
      skipsHostedTabs: true
    })
    expect(restored.browserTabsByWorktree[WT]?.map((tab) => tab.id)).toEqual(['own'])
  })
})

it('restores intranet tabs without reopening saved Chrome Web Store pages', () => {
  const session: WorkspaceSessionState = {
    activeRepoId: null,
    activeWorktreeId: WT,
    activeTabId: null,
    tabsByWorktree: {},
    terminalLayoutsByTabId: {},
    browserTabsByWorktree: {
      [WT]: [
        { ...savedTab('store'), url: 'https://chromewebstore.google.com/detail/example' },
        { ...savedTab('old-store'), url: 'https://chrome.google.com/webstore/detail/example' },
        { ...savedTab('intranet'), url: 'http://portal.intranet/' }
      ]
    }
  }
  const restored = projectHydratedBrowserSession(
    {
      activeWorktreeId: WT,
      activeTabType: 'browser',
      activeTabTypeByWorktree: {},
      openFiles: [],
      tabsByWorktree: {}
    },
    session,
    new Set([WT])
  )

  expect(restored.browserTabsByWorktree[WT]?.map((tab) => tab.url)).toEqual([
    'data:text/html,',
    'data:text/html,',
    'http://portal.intranet/'
  ])
})
