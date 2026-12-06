import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { get } from 'node:https'
import { pipeline } from 'node:stream/promises'
import type { IncomingMessage } from 'node:http'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { EmulatorError } from '../emulator-errors'
import { emulatorFailureText } from '../../../shared/emulator/emulator-failure-copy'
import { emulatorProbe, emulatorProbeError } from '../emulator-probe'
import scrcpyRelease from '../../../shared/emulator/scrcpy-server-release.json'
import { SCRCPY_SERVER_VERSION } from './scrcpy-server-deploy'

// Cache the version-pinned release asset as .jar; GitHub publishes it without that extension.
const DOWNLOAD_URL = `https://github.com/Genymobile/scrcpy/releases/download/v${SCRCPY_SERVER_VERSION}/scrcpy-server-v${SCRCPY_SERVER_VERSION}`
const MIN_VALID_BYTES = 10_000

export function scrcpyServerJarPath(): string {
  return join(
    getAppEnvironment().getPath('userData'),
    'scrcpy',
    `scrcpy-server-v${SCRCPY_SERVER_VERSION}.jar`
  )
}

export function isScrcpyServerJarReady(): boolean {
  try {
    const path = scrcpyServerJarPath()
    return existsSync(path) && statSync(path).size >= MIN_VALID_BYTES
  } catch {
    return false
  }
}

let inFlightDownload: Promise<string> | null = null

export async function ensureScrcpyServerJar(): Promise<string> {
  if (await requiresBundledScrcpy()) {
    return requireBundledScrcpyServerJar()
  }
  const path = scrcpyServerJarPath()
  if (isScrcpyServerJarReady()) {
    return path
  }
  if (!inFlightDownload) {
    inFlightDownload = downloadScrcpyServerJar(path).finally(() => {
      inFlightDownload = null
    })
  }
  return inFlightDownload
}

async function requiresBundledScrcpy(): Promise<boolean> {
  const environment = getAppEnvironment()
  if (process.platform !== 'win32' || process.arch !== 'x64' || !environment.isPackaged()) {
    return false
  }
  const metadata: { cmbOfflineAndroid?: boolean } = JSON.parse(
    await readFile(join(environment.getAppPath(), 'package.json'), 'utf8')
  )
  return metadata.cmbOfflineAndroid === true
}

async function requireBundledScrcpyServerJar(): Promise<string> {
  const path = join(process.resourcesPath, 'scrcpy', `scrcpy-server-v${SCRCPY_SERVER_VERSION}.jar`)
  const contents = await readFile(path).catch(() => null)
  if (contents && createHash('sha256').update(contents).digest('hex') === scrcpyRelease.sha256) {
    return path
  }
  throw new EmulatorError(
    'emulator_helper_failed',
    emulatorFailureText('scrcpyBundledServerUnavailable')
  )
}

async function downloadScrcpyServerJar(path: string): Promise<string> {
  emulatorProbe('scrcpy.jar.download.start', { url: DOWNLOAD_URL, dest: path })
  mkdirSync(dirname(path), { recursive: true })
  const downloadPath = `${path}.download`
  try {
    await downloadTo(DOWNLOAD_URL, downloadPath)
    if (statSync(downloadPath).size < MIN_VALID_BYTES) {
      throw new EmulatorError('emulator_helper_failed', emulatorFailureText('scrcpyServerInvalid'))
    }
    renameSync(downloadPath, path)
  } catch (error) {
    emulatorProbeError('scrcpy.jar.download.fail', error, { url: DOWNLOAD_URL })
    if (error instanceof EmulatorError) {
      throw error
    }
    const detail = error instanceof Error ? error.message : 'unknown error'
    throw new EmulatorError(
      'emulator_helper_failed',
      emulatorFailureText('scrcpyDownloadFailed', { detail })
    )
  } finally {
    rmSync(downloadPath, { force: true })
  }
  emulatorProbe('scrcpy.jar.download.ok', { dest: path, bytes: statSync(path).size })
  return path
}

function downloadTo(url: string, dest: string, redirects = 0): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error('too many redirects'))
      return
    }
    const req = get(url, (res: IncomingMessage) => {
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location) {
        // Resolve relative Locations and refuse protocol downgrades (http:).
        const next = new URL(res.headers.location, url)
        if (next.protocol !== 'https:') {
          res.resume()
          reject(new Error(`refusing non-https redirect to ${next.protocol}`))
          return
        }
        res.resume()
        downloadTo(next.toString(), dest, redirects + 1).then(resolve, reject)
        return
      }
      if (status !== 200) {
        res.resume()
        reject(new Error(`HTTP ${status}`))
        return
      }
      // pipeline rejects mid-body errors and closes the destination stream.
      pipeline(res, createWriteStream(dest)).then(resolve, reject)
    })
    req.on('error', reject)
    req.setTimeout(30_000, () => req.destroy(new Error('download timed out')))
  })
}
