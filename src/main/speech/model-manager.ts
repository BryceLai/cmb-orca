import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import type { SpeechModelState, SpeechModelStatus } from '../../shared/speech/speech-types'
import { SPEECH_MODEL_CATALOG, getCatalogModel, isLocalSpeechModel } from './model-catalog'
import { SILERO_VAD_MODEL } from './model-download-catalog'
import {
  downloadSileroVadInBackground,
  installedSileroVadPath,
  speechModelDownload
} from './speech-vad-model'
import { CMB_OFFLINE_SPEECH_MODEL_ID } from '../../shared/orca-profiles/cmb-offline-speech'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { installOfflineSpeechModels } from './offline-speech-model-import'
import { hasCloudSpeechCredentials } from './cloud-transcription-target'
import { getSupportedSpeechModels } from './speech-platform-support'
import {
  getSpeechModelCacheDirCandidates,
  migrateSpeechModelCacheIfNeeded,
  type SpeechModelCacheDir
} from './model-cache-path'
import { SpeechModelDownloadTransport } from './speech-model-download-transport'
import { hasSpeechModelFiles } from './speech-model-files'
import type { OpenSpeechDownloadRequest } from './speech-model-download-response'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { removeModelDownloadStaging } from './speech-model-download-cleanup'
import {
  previousSpeechModelDir,
  restorePreviousSpeechModelDir,
  swapInSpeechModelDir
} from './speech-model-dir-swap'

type DownloadHandle = {
  abort: () => void
  settled: Promise<void>
}

type ProgressCallback = (modelId: string, progress: number) => void

export class ModelManager extends SpeechModelDownloadTransport {
  private modelsDir: string
  private migrationSourceDir: string | null
  private migrationReady: Promise<void>
  private modelFileOperations = new Map<string, Promise<void>>()
  private activeDownloads = new Map<string, DownloadHandle>()
  private modelStates = new Map<string, SpeechModelState>()
  private progressCallbacks = new Set<ProgressCallback>()

  constructor(
    customModelsDir: string | undefined,
    openRequest: OpenSpeechDownloadRequest,
    private readonly hasCloudCredentials = hasCloudSpeechCredentials,
    readonly offlineModelsOnly = false
  ) {
    super(openRequest)
    const requestedModelsDir =
      customModelsDir || join(getAppEnvironment().getPath('userData'), 'speech-models')
    const prepared = this.prepareModelsDir(requestedModelsDir)
    this.modelsDir = prepared.modelsDir
    this.migrationSourceDir = prepared.migrationSourceDir
    // Gate reads on asynchronous migration so large copies do not block the UI.
    const recovery = this.offlineModelsOnly
      ? restorePreviousSpeechModelDir(this.getModelDir(CMB_OFFLINE_SPEECH_MODEL_ID))
      : Promise.resolve()
    this.migrationReady = recovery.then(() =>
      migrateSpeechModelCacheIfNeeded(this.migrationSourceDir, this.modelsDir)
    )
  }

  setProgressCallback(cb: ProgressCallback): () => void {
    // Subscriptions let concurrent settings windows receive progress.
    this.progressCallbacks.add(cb)
    return () => {
      this.progressCallbacks.delete(cb)
    }
  }

  getModelsDir(): string {
    return this.modelsDir
  }

  private prepareModelsDir(requestedModelsDir: string): SpeechModelCacheDir {
    let lastError: unknown = null
    for (const candidate of getSpeechModelCacheDirCandidates(requestedModelsDir)) {
      try {
        mkdirSync(candidate.modelsDir, { recursive: true })
        return candidate
      } catch (error) {
        lastError = error
        if (candidate.migrationSourceDir) {
          console.warn('[speech] Failed to prepare ASCII speech model cache:', error)
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError))
  }

  async getModelStates(os = process.platform, cpu = process.arch): Promise<SpeechModelState[]> {
    const states: SpeechModelState[] = []
    for (const manifest of getSupportedSpeechModels(SPEECH_MODEL_CATALOG, os, cpu)) {
      const state = await this.getModelState(manifest.id)
      states.push(state)
    }
    return states
  }

  async getModelState(modelId: string): Promise<SpeechModelState> {
    await this.migrationReady
    const cached = this.modelStates.get(modelId)
    if (cached && (cached.status === 'downloading' || cached.status === 'extracting')) {
      return cached
    }

    const manifest = speechModelDownload(modelId)
    if (!manifest) {
      return { id: modelId, status: 'error', error: 'Unknown model' }
    }

    if (manifest.provider !== 'local') {
      const ready = await this.hasCloudCredentials(manifest.provider)
      return { id: modelId, status: ready ? 'ready' : 'not-downloaded' }
    }

    if (this.offlineModelsOnly && modelId === SILERO_VAD_MODEL.id) {
      return {
        id: modelId,
        status: (await installedSileroVadPath(this)) ? 'ready' : 'not-downloaded'
      }
    }

    const modelDir = this.getModelDir(modelId)
    if (existsSync(modelDir) && hasSpeechModelFiles(manifest.downloadFiles, modelDir)) {
      if (this.offlineModelsOnly && !(await installedSileroVadPath(this))) {
        return { id: modelId, status: 'not-downloaded' }
      }
      const state: SpeechModelState = { id: modelId, status: 'ready' }
      this.modelStates.set(modelId, state)
      return state
    }
    if (!this.offlineModelsOnly && hasSpeechModelFiles(manifest.legacyDownloadFiles, modelDir)) {
      return { id: modelId, status: 'not-downloaded', needsUpdate: true }
    }

    return { id: modelId, status: 'not-downloaded' }
  }

  getModelDir(modelId: string): string {
    return this.getSafeModelDir(modelId)
  }

  private getSafeModelDir(modelId: string, root: string = this.modelsDir): string {
    const manifest = speechModelDownload(modelId)
    if (!manifest) {
      throw new Error(`Unknown model: ${modelId}`)
    }
    const modelsRoot = resolve(root)
    const modelDir = resolve(modelsRoot, modelId)
    const rel = relative(modelsRoot, modelDir)
    if (rel.startsWith('..') || rel === '' || rel.includes('..') || resolve(rel) === rel) {
      throw new Error(`Invalid model id: ${modelId}`)
    }
    return modelDir
  }

  importOfflineModels(zipPath: string, onVerified?: () => void): Promise<string> {
    if (!this.offlineModelsOnly) {
      return Promise.reject(new Error('Offline speech model import is unavailable'))
    }
    const modelId = CMB_OFFLINE_SPEECH_MODEL_ID
    return runKeyedSerializedOperation(this.modelFileOperations, modelId, async () => {
      await this.migrationReady
      const model = getCatalogModel(modelId)
      if (!model?.downloadFiles?.length) {
        throw new Error('SenseVoice model metadata is missing')
      }
      const files = [...model.downloadFiles, ...SILERO_VAD_MODEL.downloadFiles]
      await installOfflineSpeechModels(zipPath, this.getModelDir(modelId), files, onVerified)
      this.updateState(SILERO_VAD_MODEL.id, 'ready')
      return modelId
    })
  }

  async downloadModel(modelId: string): Promise<void> {
    if (this.offlineModelsOnly) {
      throw new Error('Import local models in Settings > Voice.')
    }
    // Do not await migration: downloads cannot race it, and cancellation needs synchronous setup.
    if (this.activeDownloads.has(modelId)) {
      return
    }

    const manifest = speechModelDownload(modelId)
    if (!manifest) {
      throw new Error(`Unknown model: ${modelId}`)
    }
    if (manifest.provider !== 'local') {
      throw new Error(`Model does not support downloads: ${modelId}`)
    }
    if (!manifest.downloadFiles?.length || !manifest.sizeBytes) {
      throw new Error(`Model download metadata missing: ${modelId}`)
    }

    const modelDir = this.getModelDir(modelId)
    if (existsSync(modelDir) && hasSpeechModelFiles(manifest.downloadFiles, modelDir)) {
      this.updateState(modelId, 'ready')
      return
    }

    this.updateState(modelId, 'downloading', 0)

    const stagingDir = `${modelDir}.partial`
    const legacyArchivePath = join(this.modelsDir, `${modelId}.tar.bz2`)
    // Crash leftovers are unverified; resuming could retain corrupt bytes.
    rmSync(stagingDir, { recursive: true, force: true })
    try {
      rmSync(legacyArchivePath, { force: true })
    } catch {
      // best-effort legacy cleanup
    }
    mkdirSync(stagingDir, { recursive: true })
    let aborted = false
    const abortController = new AbortController()
    const settled = Promise.withResolvers<void>()

    const handle: DownloadHandle = {
      abort: () => {
        aborted = true
        // Abort immediately: stalled HTTPS may never deliver another chunk.
        abortController.abort()
      },
      settled: settled.promise
    }
    this.activeDownloads.set(modelId, handle)

    try {
      await this.downloadModelFiles(
        manifest,
        stagingDir,
        modelId,
        () => aborted,
        abortController.signal
      )

      if (aborted) {
        return
      }

      await swapInSpeechModelDir(stagingDir, modelDir)
      this.updateState(modelId, 'ready')
      if (getCatalogModel(modelId)?.files?.some((file) => file.endsWith('.gguf'))) {
        downloadSileroVadInBackground(this)
      }
    } catch (err) {
      if (!aborted) {
        console.error('[speech] Model download failed:', modelId, err)
        this.updateState(modelId, 'error', undefined, String(err))
        // Settings awaits real failures; cancellation stays quiet.
        throw err
      }
    } finally {
      this.activeDownloads.delete(modelId)
      removeModelDownloadStaging(stagingDir, legacyArchivePath)
      settled.resolve()
    }
  }

  cancelDownload(modelId: string): void {
    const handle = this.activeDownloads.get(modelId)
    if (handle) {
      handle.abort()
      this.updateState(modelId, 'not-downloaded')
    }
  }

  deleteModel(modelId: string): Promise<void> {
    return runKeyedSerializedOperation(this.modelFileOperations, modelId, () =>
      this.removeModelFiles(modelId)
    )
  }

  private async removeModelFiles(modelId: string): Promise<void> {
    await this.migrationReady
    if (!getCatalogModel(modelId)) {
      throw new Error(`Unknown model: ${modelId}`)
    }
    const manifest = getCatalogModel(modelId)
    if (!manifest || !isLocalSpeechModel(manifest)) {
      throw new Error(`Model does not support deletion: ${modelId}`)
    }
    const download = this.activeDownloads.get(modelId)
    this.cancelDownload(modelId)
    // A swap already under way ignores cancel; deleting mid-swap could race its restore.
    await download?.settled
    // Remove the migration source too or next launch resurrects the model.
    const modelDirs = [this.getModelDir(modelId)]
    if (this.migrationSourceDir) {
      modelDirs.push(this.getSafeModelDir(modelId, this.migrationSourceDir))
    }
    for (const modelDir of modelDirs) {
      for (const path of [modelDir, `${modelDir}.partial`, previousSpeechModelDir(modelDir)]) {
        await rm(path, { recursive: true, force: true })
      }
    }
    await rm(join(this.modelsDir, `${modelId}.tar.bz2`), { force: true })
    this.modelStates.delete(modelId)
  }

  private updateState(
    modelId: string,
    status: SpeechModelStatus,
    progress?: number,
    error?: string
  ): void {
    const previous = this.modelStates.get(modelId)
    // Whole-percent state matches the UI and prevents chunk-level IPC/poll churn.
    const reportedProgress =
      status === 'downloading' && progress !== undefined
        ? Math.round(progress * 100) / 100
        : progress
    if (
      status === 'downloading' &&
      previous?.status === 'downloading' &&
      previous.error === error &&
      previous.progress === reportedProgress
    ) {
      return
    }
    const state: SpeechModelState = { id: modelId, status, progress: reportedProgress, error }
    this.modelStates.set(modelId, state)
    // Repeated non-download states may be a window's only resync signal.
    const progressValue = reportedProgress ?? (status === 'extracting' ? 0.95 : -1)
    for (const callback of this.progressCallbacks) {
      callback(modelId, progressValue)
    }
  }

  protected reportDownloadProgress(modelId: string, progress: number): void {
    this.updateState(modelId, 'downloading', progress)
  }
}
