export const BUBBLE_FLIGHT_MS = 1600
export const BUBBLE_LAND_MS = BUBBLE_FLIGHT_MS + 360
export const BUBBLE_GAP_MS = 3400
export const ORCHESTRATION_CLI_COMMAND_TIMINGS_MS = [250, 2500, 5200, 8600] as const
export const ORCHESTRATION_CLI_COMMAND_LOOP_MS = 12800

export type AgentKey = 'coord-pi' | 'child-codebuddy' | 'child-pi'

export type Beat = {
  from: AgentKey
  to: AgentKey
  recipientMsg?: string
  coordMsg?: string
  // Mark the sender done on departure, when it reports back to the orchestrator.
  senderFinishes?: boolean
}

export const PHASE1_BEATS: readonly Beat[] = [
  {
    from: 'coord-pi',
    to: 'child-codebuddy',
    recipientMsg: 'Adding the email_verified column…'
  },
  {
    from: 'coord-pi',
    to: 'child-pi',
    recipientMsg: 'Wiring withSession middleware…'
  },
  {
    from: 'child-codebuddy',
    to: 'coord-pi',
    coordMsg: 'PR 1/2 ready',
    senderFinishes: true
  },
  {
    from: 'child-pi',
    to: 'coord-pi',
    coordMsg: 'PR 2/2 ready',
    senderFinishes: true
  }
]

export const COORD_INITIAL_MSG = 'Splitting auth rewrite into 2 PRs…'
export const CHILD_CODEBUDDY_INITIAL_MSG = 'Writing the users table migration…'
export const CHILD_PI_INITIAL_MSG = 'Sketching withSession middleware…'

export type AgentRowState = 'working' | 'done'

export type RowState = Record<AgentKey, AgentRowState>
export type RowMessages = Record<AgentKey, string>
export type RowFlash = Partial<Record<AgentKey, number>>
export type RowPending = Partial<Record<AgentKey, boolean>>

export const INITIAL_ROW_STATE: RowState = {
  'coord-pi': 'working',
  'child-codebuddy': 'working',
  'child-pi': 'working'
}

export const INITIAL_ROW_MESSAGES: RowMessages = {
  'coord-pi': COORD_INITIAL_MSG,
  'child-codebuddy': CHILD_CODEBUDDY_INITIAL_MSG,
  'child-pi': CHILD_PI_INITIAL_MSG
}
