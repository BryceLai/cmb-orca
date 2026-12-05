import { UNSHIPPED_AGENT_TAB_ACTION_IDS } from '../../shared/keybindings/definitions'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { KeybindingActionId } from '../../shared/keybindings/types'

const AGENT_DASHBOARD_OFF: readonly KeybindingActionId[] = [
  'dashboard.toggle',
  ...UNSHIPPED_AGENT_TAB_ACTION_IDS
]

/** Actions whose feature is switched off: their saved chords stay stored but must not claim keys. */
export function getUnavailableKeybindingActionIds(
  settings: Pick<GlobalSettings, 'experimentalAgentDashboardPopout'> | null | undefined
): readonly KeybindingActionId[] {
  return settings?.experimentalAgentDashboardPopout === true
    ? UNSHIPPED_AGENT_TAB_ACTION_IDS
    : AGENT_DASHBOARD_OFF
}
