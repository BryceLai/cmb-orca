import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'

export function isCmbOfflineWindowsDesktop(): boolean {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    return false
  }
  const environment = getAppEnvironment()
  if (!environment.isPackaged()) {
    return false
  }
  const metadata: { cmbOfflineAndroid?: boolean } = JSON.parse(
    readFileSync(join(environment.getAppPath(), 'package.json'), 'utf8')
  )
  return metadata.cmbOfflineAndroid === true
}
