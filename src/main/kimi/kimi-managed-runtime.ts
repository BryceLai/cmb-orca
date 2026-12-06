import { join } from 'node:path'
import type { ManagedAgentCli } from '../node-runtime/managed-runtime-release'

// Keep previously installed releases discoverable from disk.
export const KIMI_MANAGED_CLI: ManagedAgentCli = {
  runtime: {
    label: 'Kimi Code',
    root: (dataDirectory) => join(dataDirectory, 'agent-runtimes', 'kimi'),
    pin: () => null
  },
  available: () => false,
  executable: (folder) => join(folder, process.platform === 'win32' ? 'kimi.exe' : 'kimi')
}
