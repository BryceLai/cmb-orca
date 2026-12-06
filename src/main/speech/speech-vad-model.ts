import { join } from 'node:path'
import { getCatalogModel } from './model-catalog'
import { SILERO_VAD_MODEL, type SpeechModelDownload } from './model-download-catalog'
import type { ModelManager } from './model-manager'
import { CMB_OFFLINE_SPEECH_MODEL_ID } from '../../shared/orca-profiles/cmb-offline-speech'
import { speechModelFilePresent } from './speech-model-files'

/** A catalog model, or the VAD helper the model manager downloads the same way but never lists. */
export function speechModelDownload(modelId: string): SpeechModelDownload | undefined {
  return modelId === SILERO_VAD_MODEL.id ? SILERO_VAD_MODEL : getCatalogModel(modelId)
}

/** Fetch the VAD for later dictations; until it lands, offline text arrives at stop as before. */
export function downloadSileroVadInBackground(models: ModelManager): void {
  if (models.offlineModelsOnly) {
    return
  }
  models.downloadModel(SILERO_VAD_MODEL.id).catch((error: unknown) => {
    console.warn('[speech] Silero VAD download failed:', error)
  })
}

export async function installedSileroVadPath(models: ModelManager): Promise<string | undefined> {
  const [file] = SILERO_VAD_MODEL.downloadFiles
  if (models.offlineModelsOnly) {
    const importedDir = models.getModelDir(CMB_OFFLINE_SPEECH_MODEL_ID)
    if (await speechModelFilePresent(file, importedDir)) {
      return join(importedDir, file.name)
    }
  }

  const cachedDir = models.getModelDir(SILERO_VAD_MODEL.id)
  return (await speechModelFilePresent(file, cachedDir)) ? join(cachedDir, file.name) : undefined
}

/** Whether a model-state change for `modelId` means the Silero VAD file is now in place. */
export async function sileroVadLanded(models: ModelManager, modelId: string): Promise<boolean> {
  return modelId === SILERO_VAD_MODEL.id && (await installedSileroVadPath(models)) !== undefined
}
