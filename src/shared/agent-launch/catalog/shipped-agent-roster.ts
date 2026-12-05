import type { TuiAgent } from './tui-agent'
import { isTuiAgent } from './tui-agent-config'

declare const CMB_UPSTREAM_AGENT_TEST_CATALOG: boolean

const CMB_AGENT_IDS = [
  'pi',
  'qwen-code',
  'kimi',
  'dsh',
  'codebuddy',
  'mimo-code'
] as const satisfies readonly TuiAgent[]

const shippedAgentIds: ReadonlySet<string> = new Set(CMB_AGENT_IDS)

export function isShippedTuiAgent(agent: TuiAgent): boolean
export function isShippedTuiAgent(agent: unknown): agent is TuiAgent
export function isShippedTuiAgent(agent: unknown): boolean {
  // Keep the upstream companion tests exercising shared adapters and historic data.
  if (typeof CMB_UPSTREAM_AGENT_TEST_CATALOG === 'boolean' && CMB_UPSTREAM_AGENT_TEST_CATALOG) {
    return isTuiAgent(agent)
  }
  return typeof agent === 'string' && shippedAgentIds.has(agent)
}
