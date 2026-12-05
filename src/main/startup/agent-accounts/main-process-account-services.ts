import { isShippedTuiAgent } from '../../../shared/agent-launch/catalog/shipped-agent-roster'
import { getClaudeAgentViewService } from '../../claude/agent-view/agent-view-service'
import { ClaudeRuntimeAuthService } from '../../claude-accounts/runtime-auth-service'
import { CodexRuntimeHomeService } from '../../codex-accounts/runtime-home-service'
import { createDesktopCodexSessionMigration } from '../../codex/history/backfill/desktop-codex-session-migration'
import { KeybindingService } from '../../keybindings/keybinding-service'
import { getUnavailableKeybindingActionIds } from '../../keybindings/keybinding-feature-gates'
import { setAgentBrowserUseEnabledResolver } from '../../browser/browser-team-policy'
import { setGiteaApiBaseUrlResolver } from '../../gitea/auth-config'
import { browserManager } from '../../browser/guest-lifecycle/manager/browser-manager'
import type { DesktopCore } from '../../core-desktop/desktop-core'
import type { Store } from '../../persistence/loading-store/store'
import { areFloatingWorkspaceShortcutsActive } from '../../../shared/settings/floating-workspace-cohort'
import { createDesktopOrcaAccountService } from '../desktop-orca-account-service'
import { installOrcaServerSignIn } from '../../orca-profiles/orca-server-sign-in-slot'
import { installGoogleConnect } from '../../google/google-connect-slot'
import { setBotToolSignInBrowser } from '../../bots/tool-oauth/bot-tool-sign-in-browser-slot'

export type DesktopAccountServiceDeps = {
  store: Store
  homePath: string
  isQuitting: () => boolean
  openExternal: (url: string) => Promise<void>
}

export function initializeMainProcessAccountServices(
  core: DesktopCore,
  { store, homePath, isQuitting, openExternal }: DesktopAccountServiceDeps
): void {
  if (!core.claudeUsage || !core.codexUsage) {
    throw new Error('Usage stores must be initialized before account services')
  }
  const agentView = getClaudeAgentViewService()
  void agentView.reconcile(store.getSettings())
  store.onSettingsChanged((_updates, settings) => void agentView.reconcile(settings))
  const codexRuntimeHome = new CodexRuntimeHomeService(store)
  core.codexRuntimeHome = codexRuntimeHome
  core.claudeRuntimeAuth = new ClaudeRuntimeAuthService(store)
  if (isShippedTuiAgent('codex')) {
    core.codexSessionMigration = createDesktopCodexSessionMigration(
      store,
      () => core.codexRuntimeHome,
      isQuitting
    )
    // Saving the field rewrites it even unchanged; only a new host folder or sharing switch counts.
    const importSetting = (): string =>
      `${store.getSettings().codexSessionSourceHome?.host ?? ''}\0${store.getSettings().codexShareHistoryAcrossAccounts}`
    let lastImportSetting = importSetting()
    store.onSettingsChanged(() => {
      const next = importSetting()
      if (next !== lastImportSetting) {
        lastImportSetting = next
        codexRuntimeHome.importCodexHistoryInBackground({ settingChanged: true })
      }
    })
  }
  core.orcaAccount = createDesktopOrcaAccountService(openExternal)
  const orcaAccount = core.orcaAccount
  // A paired client may sign this host in too (D3); the desktop keeps its own window sign-in.
  installOrcaServerSignIn(async () => {
    const { OrcaServerSignIn } = await import('../../orca-profiles/orca-server-sign-in')
    return new OrcaServerSignIn({ account: orcaAccount })
  })
  installGoogleConnect(async () => {
    const { GoogleConnect } = await import('../../google/google-connect')
    return new GoogleConnect({ openBrowser: openExternal })
  })
  setBotToolSignInBrowser(openExternal)
  core.codexSessionMigration?.scheduleInitialRun()
  core.keybindings = new KeybindingService({
    homePath,
    getLegacyOverrides: () => store.getSettings().keybindings,
    legacyTabSwitchDefaults: store.getSettings().tabSwitchKeybindingSeed === 'legacy',
    legacySearchDefaults:
      (process.platform === 'darwin'
        ? store.getSettings().searchKeybindingSeed
        : store.getSettings().nonMacSearchKeybindingSeed) === 'legacy',
    getFloatingWorkspaceShortcutsActive: () =>
      areFloatingWorkspaceShortcutsActive(store.getSettings()),
    getUnavailableActionIds: () => getUnavailableKeybindingActionIds(store.getSettings())
  })
  // Map first, then the predicate committed with it, so guests never pair a stale map with it.
  browserManager.setSettingsResolver(() => ({
    keybindings: core.keybindings?.getOverrides(),
    floatingWorkspaceShortcutsActive: core.keybindings?.committedFloatingWorkspaceShortcutsActive()
  }))
  setAgentBrowserUseEnabledResolver(() => store.getSettings().agentBrowserUseEnabled !== false)
  setGiteaApiBaseUrlResolver(() => store.getSettings().giteaApiBaseUrl)
}
