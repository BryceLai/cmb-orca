import { statSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { SpeechModelDownloadFile } from '../../shared/speech/speech-types'

export async function speechModelFilePresent(
  { name, sizeBytes }: SpeechModelDownloadFile,
  modelDir: string
): Promise<boolean> {
  const entry = await stat(join(modelDir, name)).catch(() => undefined)
  return entry?.isFile() === true && entry.size === sizeBytes
}

/** Whether every listed file is in `modelDir` at its expected size. */
export function hasSpeechModelFiles(
  files: readonly SpeechModelDownloadFile[] | undefined,
  modelDir: string
): boolean {
  if (!files) {
    return false
  }
  return files.every(({ name, sizeBytes }) => {
    try {
      return statSync(join(modelDir, name)).size === sizeBytes
    } catch {
      return false
    }
  })
}
