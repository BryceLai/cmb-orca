import { MANAGED_HOSTS_AVAILABLE } from '@/runtime/hosts/managed-hosts-available'
import { Activity, Blocks, GitCommitHorizontal, Plug, Server } from 'lucide-react'
import React from 'react'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { togglePluginsSettings } from '@/components/settings/navigation/open-plugins-settings'
import { shouldShowPluginsStatusSegment } from '@/components/app-rail/plugins-rail-page-visibility'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import type { StatusBarController } from './use-status-bar-controller'

export function StatusBarVisibilityMenu({
  controller
}: {
  controller: StatusBarController
}): React.JSX.Element {
  const t = useTranslate()
  const {
    menuOpen,
    menuPoint,
    recordFeatureInteraction,
    setMenuOpen,
    statusBarItems,
    toggleStatusBarItem
  } = controller
  // Plugins moved here from its status bar icon; with the app rail on it lives on the rail instead.
  const showPlugins =
    useAppStore((s) => shouldShowPluginsStatusSegment(s.settings)) && !isPairedWebClientWindow()
  const pluginsShortcut = useShortcutKeyComboDetails('view.plugins')

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none absolute size-px opacity-0"
          style={{ left: menuPoint.x, top: menuPoint.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-0 w-fit" sideOffset={0} align="start">
        {MANAGED_HOSTS_AVAILABLE ? (
          <DropdownMenuCheckboxItem
            checked={statusBarItems.includes('ssh')}
            onCheckedChange={() => {
              recordFeatureInteraction('ssh')
              toggleStatusBarItem('ssh')
            }}
          >
            <Server className="size-3.5" />
            {t('auto.components.status.bar.StatusBar.24ac89df1a', 'Remote Hosts')}
          </DropdownMenuCheckboxItem>
        ) : null}
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('resource-usage')}
          onCheckedChange={() => {
            recordFeatureInteraction('resource-manager')
            toggleStatusBarItem('resource-usage')
          }}
        >
          <Activity className="size-3.5" />
          {t('auto.components.status.bar.StatusBar.d1e1a7a6bf', 'Resource Manager')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('ports')}
          onCheckedChange={() => {
            recordFeatureInteraction('ports')
            toggleStatusBarItem('ports')
          }}
        >
          <Plug className="size-3.5" />
          {t('auto.components.status.bar.StatusBar.9659e38343', 'Ports')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('git-blame')}
          onCheckedChange={() => toggleStatusBarItem('git-blame')}
        >
          <GitCommitHorizontal className="size-3.5" />
          {t('editor.gitBlame.statusBarItem', 'Git Blame')}
        </DropdownMenuCheckboxItem>
        {showPlugins ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={togglePluginsSettings}>
              <Blocks className="size-3.5" />
              {t('auto.components.settings.PluginsSettingsSection.title', 'Plugins')}
              {pluginsShortcut.length > 0 ? (
                <DropdownMenuShortcut>
                  <span className="inline-flex items-center gap-1">
                    {pluginsShortcut.map((combo) => (
                      <ShortcutKeyCombo
                        key={`${combo.doubleTap}:${combo.keys.join('+')}`}
                        keys={combo.keys}
                        doubleTap={combo.doubleTap}
                      />
                    ))}
                  </span>
                </DropdownMenuShortcut>
              ) : null}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
