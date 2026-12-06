import { join, win32 } from 'node:path'
import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import { writeFolderContextFile } from '../acp/launch/acp-folder-context-file'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import { devAgentListedSelection, devAgentModelPolicy } from './devagent-acp-model-policy'

export const DEVAGENT_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'devagent',
  command: 'devagent',
  args: () => ['--acp'],
  env: {},
  dialect: {
    sessionModelPolicy: devAgentModelPolicy,
    listedSelection: devAgentListedSelection,
    withheldCommands: ['model'],
    reopenRequiresSavedSession: true,
    sessionCwd: (cwd, platform) => (platform === 'win32' ? win32.normalize(cwd) : cwd)
  },
  loginCommand: agentSessionSetupFor('devagent')?.loginCommand ?? [],
  account: directoryAccountBinding('DEVAGENT_HOME', (homePath) => join(homePath, '.devagent')),
  installDirectories: () => [],
  instructions: {
    eachStart: true,
    launch: async ({ text, cwd }) => {
      await writeFolderContextFile(cwd, 'DevAgent.md', 'DevAgent', text)
      return {}
    }
  },
  instructionsInWorkspace: true,
  transcriptImport: null,
  sessionHistory: {
    rowAgents: [],
    rowSessionId: (link) => link.handle.nativeId,
    parseResumeArgs: () => null
  },
  modelDiscovery: { kind: 'unavailable', reason: 'DevAgent lists CMB models in the active chat.' }
}
