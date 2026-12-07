import { BrowserWindow } from 'electron'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import { showSingleFlightOpenDialog } from './dialogs/single-flight-open-dialog'
import {
  usesCmbOfflineSpeech,
  type OfflineSpeechImportPhase
} from '../../shared/orca-profiles/cmb-offline-speech'
import { SPEECH_MODEL_CATALOG } from '../speech/model-catalog'
import { getSupportedSpeechModels } from '../speech/speech-platform-support'
import type { Store } from '../persistence/loading-store/store'
import { getSpeechModelManager } from '../speech/speech-runtime-service'

export function registerSpeechModelCatalogHandlers(ipc: IpcHandleRegistrar, store: Store): void {
  ipc.handle('speech:getCatalog', () => getSupportedSpeechModels(SPEECH_MODEL_CATALOG))
  ipc.handle('speech:getModelStates', () => getSpeechModelManager(store).getModelStates())
  ipc.handle('speech:importOfflineModels', async (event) => {
    if (!usesCmbOfflineSpeech(process.platform, process.arch)) {
      throw new Error('Offline speech model import is unavailable')
    }
    const { canceled, filePaths } = await showSingleFlightOpenDialog(
      { properties: ['openFile'], filters: [{ name: 'ZIP', extensions: ['zip'] }] },
      BrowserWindow.fromWebContents(event.sender)
    )
    if (canceled || !filePaths[0]) {
      return null
    }
    const report = (phase: OfflineSpeechImportPhase): void => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('speech:offlineImportPhase', phase)
      }
    }
    report('verifying')
    return getSpeechModelManager(store).importOfflineModels(filePaths[0], () =>
      report('installing')
    )
  })
}
