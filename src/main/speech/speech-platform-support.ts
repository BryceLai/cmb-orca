import type { SpeechModelManifest } from '../../shared/speech/speech-types'
import { isCmbOfflineWindowsDesktop } from '../host/cmb-offline-windows-desktop'
import transcribeCppPackages from '../../shared/speech/native-recognizer/transcribe-cpp-packages.json'

export function supportsLocalSpeechRecognition(
  platform: NodeJS.Platform = process.platform,
  architecture: string = process.arch
): boolean {
  return Object.hasOwn(transcribeCppPackages, `${platform}-${architecture}`)
}

export function getSupportedSpeechModels(
  models: SpeechModelManifest[],
  platform: NodeJS.Platform = process.platform,
  architecture: string = process.arch
): SpeechModelManifest[] {
  const supportsLocal = supportsLocalSpeechRecognition(platform, architecture)
  const allowsFixedOpenAi = !isCmbOfflineWindowsDesktop()
  if (supportsLocal && allowsFixedOpenAi) {
    return models
  }
  return models.filter(
    ({ provider }) =>
      (supportsLocal || provider !== 'local') && (allowsFixedOpenAi || provider !== 'openai')
  )
}

export function getSupportedSpeechModelSelection(
  selectedModelId: string,
  models: SpeechModelManifest[],
  platform: NodeJS.Platform = process.platform,
  architecture: string = process.arch
): string {
  if (!selectedModelId) {
    return ''
  }
  return getSupportedSpeechModels(models, platform, architecture).some(
    (model) => model.id === selectedModelId
  )
    ? selectedModelId
    : ''
}
