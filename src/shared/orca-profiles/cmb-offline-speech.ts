export const CMB_OFFLINE_SPEECH_MODEL_ID = 'sense-voice-zh-en-ja-ko-yue'

export type OfflineSpeechImportPhase = 'verifying' | 'installing'

export function usesCmbOfflineSpeech(platform: NodeJS.Platform, arch: string): boolean {
  return platform === 'win32' && arch === 'x64'
}
