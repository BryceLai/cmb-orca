import { useEffect, useState } from 'react'
import { useFloatingWorkspaceShortcutLabel } from '@/lib/keyboard/with-shortcut-hint'
import { useAppStore } from '../../../store/index'
import { selectFloatingWorkspaceHasUnread } from '../../../store/workspaces/floating/floating-workspace-unread-selector'
import { CLOSE_ALL_CONTEXT_MENUS_EVENT } from '@/lib/overlay-interaction/close-all-context-menus'
import { useTranslate } from '@/i18n/use-translate'

export function useStatusBarController(floatingTerminalOpen: boolean) {
  const t = useTranslate()
  const floatingTerminalShortcut = useFloatingWorkspaceShortcutLabel('floatingTerminal.toggle')
  const settings = useAppStore((s) => s.settings)
  const statusBarVisible = useAppStore((s) => s.statusBarVisible)
  const statusBarItems = useAppStore((s) => s.statusBarItems)
  const recordFeatureInteraction = useAppStore((s) => s.recordFeatureInteraction)
  const hasFloatingUnread = useAppStore(selectFloatingWorkspaceHasUnread)
  const toggleStatusBarItem = useAppStore((s) => s.toggleStatusBarItem)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPoint, setMenuPoint] = useState({ x: 0, y: 0 })
  useEffect(() => {
    const closeMenu = (): void => setMenuOpen(false)
    window.addEventListener(CLOSE_ALL_CONTEXT_MENUS_EVENT, closeMenu)
    return () => window.removeEventListener(CLOSE_ALL_CONTEXT_MENUS_EVENT, closeMenu)
  }, [])

  if (!statusBarVisible) {
    return null
  }

  const floatingTerminalActionLabel = floatingTerminalOpen
    ? t('auto.components.status.bar.floatingWorkspace.minimize', 'Minimize Floating Workspace')
    : t('auto.components.status.bar.floatingWorkspace.show', 'Show Floating Workspace')
  const showFloatingWorkspaceAttentionDot = !floatingTerminalOpen && hasFloatingUnread

  return {
    floatingTerminalActionLabel,
    floatingTerminalShortcut,
    menuOpen,
    menuPoint,
    petEnabled: settings?.experimentalPet === true,
    recordFeatureInteraction,
    setMenuOpen,
    setMenuPoint,
    showFloatingTerminalToggle:
      settings?.floatingTerminalEnabled === true &&
      settings.floatingTerminalTriggerLocation === 'status-bar',
    showFloatingWorkspaceAttentionDot,
    showGitBlame: statusBarItems.includes('git-blame'),
    showPorts: statusBarItems.includes('ports'),
    showResourceUsage: statusBarItems.includes('resource-usage'),
    showSsh: statusBarItems.includes('ssh'),
    statusBarItems,
    toggleStatusBarItem
  }
}

export type StatusBarController = NonNullable<ReturnType<typeof useStatusBarController>>
