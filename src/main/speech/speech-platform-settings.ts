import { getDefaultVoiceSettings } from '../../shared/orca-profiles/constants'
import type { Store } from '../persistence/loading-store/store'
import { SPEECH_MODEL_CATALOG } from './model-catalog'
import { getSupportedSpeechModelSelection } from './speech-platform-support'

export function reconcileUnsupportedSpeechSettings(
  store: Store,
  platform: NodeJS.Platform = process.platform,
  architecture: string = process.arch
): boolean {
  const currentVoice = store.getSettings().voice ?? getDefaultVoiceSettings()
  const selectedModelId = getSupportedSpeechModelSelection(
    currentVoice.sttModel,
    SPEECH_MODEL_CATALOG,
    platform,
    architecture
  )
  if (selectedModelId === currentVoice.sttModel) {
    return false
  }
  // Clear unavailable selections so Voice can show the setup prompt.
  store.updateSettings(
    { voice: { ...currentVoice, sttModel: selectedModelId } },
    { notifyListeners: true }
  )
  return true
}
