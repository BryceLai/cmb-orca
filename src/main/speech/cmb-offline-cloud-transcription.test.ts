import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { getAppEnvironment, setAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { initializeCmbOfflineWindowsDesktop } from '../host/cmb-offline-windows-desktop'
import {
  canReadCloudSpeechCredentials,
  hasCloudSpeechCredentials,
  resolveCloudTranscriptionTarget
} from './cloud-transcription-target'
import { SPEECH_MODEL_CATALOG } from './model-catalog'
import { saveVerifiedOpenAiSpeechApiKey } from './openai-api-key-verification'
import { getSupportedSpeechModelSelection } from './speech-platform-support'

it('blocks fixed OpenAI credentials and targets in a packaged CMB desktop', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orca-cmb-dictation-'))
  const environment = getAppEnvironment()
  writeFileSync(join(root, 'package.json'), '{"cmbOfflineAndroid":true}')
  vi.stubGlobal(
    'process',
    Object.create(process, {
      platform: { value: 'win32' },
      arch: { value: 'x64' }
    })
  )
  const fetch = vi.fn(async () => {
    throw new Error('Unexpected speech request')
  })
  vi.stubGlobal('fetch', fetch)
  setAppEnvironment({ ...environment, isPackaged: () => true, getAppPath: () => root })
  try {
    await initializeCmbOfflineWindowsDesktop()
    const blocked = 'Fixed OpenAI dictation is unavailable in CMB offline mode'
    await expect(hasCloudSpeechCredentials('openai')).resolves.toBe(false)
    await expect(canReadCloudSpeechCredentials('openai')).resolves.toBe(false)
    await expect(resolveCloudTranscriptionTarget('openai-gpt-transcribe')).rejects.toThrow(blocked)
    await expect(resolveCloudTranscriptionTarget('openai-gpt-4o-transcribe')).rejects.toThrow(
      blocked
    )
    await expect(saveVerifiedOpenAiSpeechApiKey('test-key')).rejects.toThrow(blocked)
    expect(fetch).not.toHaveBeenCalled()
    expect(getSupportedSpeechModelSelection('openai-gpt-transcribe', SPEECH_MODEL_CATALOG)).toBe('')
    expect(getSupportedSpeechModelSelection('openai-compatible', SPEECH_MODEL_CATALOG)).toBe(
      'openai-compatible'
    )
  } finally {
    setAppEnvironment(environment)
    vi.unstubAllGlobals()
    await initializeCmbOfflineWindowsDesktop()
    rmSync(root, { force: true, recursive: true })
  }
})
