import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { getAppEnvironment, setAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { matchEmulatorErrorCopy } from '../../../shared/emulator/emulator-failure-copy'
import { ensureScrcpyServerJar } from './scrcpy-server-download'

it('a packaged Windows build only requires verified bundled scrcpy with CMB offline metadata', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-scrcpy-'))
  const resourcesPath = join(root, 'resources')
  const userData = join(root, 'profile')
  const bundledDir = join(resourcesPath, 'scrcpy')
  const cachedDir = join(userData, 'scrcpy')
  const filename = 'scrcpy-server-v2.4.jar'
  const packageJson = join(root, 'package.json')
  const previousEnvironment = getAppEnvironment()

  vi.stubGlobal(
    'process',
    Object.create(process, {
      platform: { value: 'win32' },
      arch: { value: 'x64' },
      resourcesPath: { value: resourcesPath }
    })
  )
  setAppEnvironment({
    ...previousEnvironment,
    isPackaged: () => true,
    getAppPath: () => root,
    getPath: () => userData
  })

  try {
    mkdirSync(bundledDir, { recursive: true })
    mkdirSync(cachedDir, { recursive: true })
    const cachedPath = join(cachedDir, filename)
    writeFileSync(cachedPath, Buffer.alloc(69_007))
    writeFileSync(packageJson, '{}')
    await expect(ensureScrcpyServerJar()).resolves.toBe(cachedPath)

    writeFileSync(packageJson, '{"cmbOfflineAndroid":true}')
    const bundledPath = join(bundledDir, filename)
    writeFileSync(bundledPath, Buffer.alloc(69_007))

    for (const state of ['corrupt', 'missing']) {
      if (state === 'missing') {
        rmSync(bundledPath)
      }
      const error = await ensureScrcpyServerJar().catch((failure: unknown) => failure)
      expect(error).toMatchObject({ code: 'emulator_helper_failed' })
      assert(error instanceof Error)
      expect(matchEmulatorErrorCopy('emulator_helper_failed', error.message)).toMatchObject({
        code: 'scrcpyBundledServerUnavailable'
      })
    }
  } finally {
    setAppEnvironment(previousEnvironment)
    vi.unstubAllGlobals()
    rmSync(root, { recursive: true, force: true })
  }
})
