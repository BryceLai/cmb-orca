import { join } from 'node:path'
import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'

export const DEVAGENT_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'devagent',
  command: 'devagent',
  args: () => ['--acp'],
  env: {},
  dialect: { readOnlyModel: true, withheldCommands: ['model'] },
  loginCommand: agentSessionSetupFor('devagent')?.loginCommand ?? [],
  account: directoryAccountBinding('DEVAGENT_HOME', (homePath) => join(homePath, '.devagent')),
  installDirectories: () => [],
  transcriptImport: null,
  sessionHistory: {
    rowAgents: [],
    rowSessionId: (link) => link.handle.nativeId,
    parseResumeArgs: () => null
  },
  modelDiscovery: { kind: 'unavailable', reason: 'DevAgent uses the model configured in its CLI.' }
}
