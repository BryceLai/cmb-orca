import { join, win32 } from 'node:path'
import { devAgentQuestionRequest } from '../acp/acp-dialects/qwen-code-questions'
import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import { writeFolderContextFile } from '../acp/launch/acp-folder-context-file'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import { devAgentListedSelection, devAgentModelPolicy } from './devagent-acp-model-policy'

function devAgentSessionCwd(cwd: string, platform: NodeJS.Platform): string {
  if (platform !== 'win32') {
    return cwd
  }
  const normalized = win32.normalize(cwd)
  return normalized !== win32.parse(normalized).root && normalized.endsWith(win32.sep)
    ? normalized.slice(0, -1)
    : normalized
}

export const DEVAGENT_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'devagent',
  command: 'devagent',
  args: () => ['--acp'],
  env: {},
  dialect: {
    request: devAgentQuestionRequest,
    sessionModelPolicy: devAgentModelPolicy,
    listedSelection: devAgentListedSelection,
    withheldCommands: ['model'],
    reopenRequiresSavedSession: true,
    sessionCwd: devAgentSessionCwd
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
  permissionModeConfig: {
    minimumVersion: '0.3.7',
    values: { ask: 'default', 'accept-edits': 'auto-edit', 'full-access': 'yolo' },
    reopenReportsEnforcedMode: true
  },
  modelDiscovery: { kind: 'unavailable', reason: 'DevAgent lists CMB models in the active chat.' }
}
