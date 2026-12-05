// Per-step copy for the agents-orchestration tile in the Explore Orca modal.

export type AgentsStepId = 'statuses' | 'usage' | 'orchestration'

export type AgentsStep = {
  readonly id: AgentsStepId
  readonly name: string
  // Subtitle naming the current workflow slice.
  readonly subtitle: string
  readonly description: string
  readonly optional?: boolean
}

export const AGENTS_STEPS: readonly AgentsStep[] = [
  {
    id: 'statuses',
    name: 'Visibility',
    subtitle: 'Agent Visibility',
    description: 'Know which agents are working, waiting, live, or blocked.'
  },
  {
    id: 'orchestration',
    name: 'Orchestration',
    subtitle: 'Orchestration',
    description: 'Enable agents to manage and coordinate Orca workspaces to execute larger tasks.'
  }
] as const

export function getAgentsSteps(): readonly AgentsStep[] {
  return AGENTS_STEPS
}
