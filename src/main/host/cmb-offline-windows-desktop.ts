import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'

let packagedOfflineMetadata: boolean | undefined

function isPackagedWindowsX64(): boolean {
  return process.platform === 'win32' && process.arch === 'x64' && getAppEnvironment().isPackaged()
}

export function isCmbOfflineWindowsDesktop(): boolean {
  return isPackagedWindowsX64() && packagedOfflineMetadata !== false
}

export async function initializeCmbOfflineWindowsDesktop(): Promise<void> {
  packagedOfflineMetadata = undefined
  if (!isPackagedWindowsX64()) {
    return
  }
  const metadata: { cmbOfflineWindowsDesktop?: boolean } = JSON.parse(
    await readFile(join(getAppEnvironment().getAppPath(), 'package.json'), 'utf8')
  )
  packagedOfflineMetadata = metadata.cmbOfflineWindowsDesktop === true
}
