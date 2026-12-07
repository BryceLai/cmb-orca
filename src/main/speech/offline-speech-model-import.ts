import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readNodeFileWithinLimit } from '../../shared/file-content/node-bounded-file-reader'
import type { SpeechModelDownloadFile } from '../../shared/speech/speech-types'
import { swapInSpeechModelDir } from './speech-model-dir-swap'

const MAX_ZIP_OVERHEAD = 4 * 1024 * 1024

export async function installOfflineSpeechModels(
  zipPath: string,
  modelDir: string,
  files: readonly Pick<SpeechModelDownloadFile, 'name' | 'sizeBytes' | 'sha256'>[],
  onVerified?: () => void
): Promise<void> {
  const { unzip } = await import('fflate')
  const expected = new Map(files.map((file) => [file.name, file.sizeBytes]))
  const maxBytes = files.reduce((total, file) => total + file.sizeBytes, MAX_ZIP_OVERHEAD)
  const { buffer } = await readNodeFileWithinLimit(zipPath, maxBytes, { regularFileOnly: true })
  if (buffer.length < 22) {
    throw new Error('Invalid model ZIP')
  }
  const seen = new Set<string>()
  let invalidEntry: string | undefined
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(
      buffer,
      {
        filter: ({ name, size, originalSize, compression }) => {
          const expectedSize = expected.get(name)
          if (expectedSize === undefined) {
            return false
          }
          if (
            seen.has(name) ||
            originalSize !== expectedSize ||
            (compression === 0 && size !== expectedSize)
          ) {
            invalidEntry = name
            return false
          }
          seen.add(name)
          return true
        }
      },
      (error, unpacked) => (error ? reject(error) : resolve(unpacked))
    )
  })

  if (invalidEntry) {
    throw new Error(`Invalid or duplicate model file: ${invalidEntry}`)
  }

  const verified = files.map(({ name, sizeBytes, sha256 }) => {
    const data = entries[name]
    if (!data || data.byteLength !== sizeBytes) {
      throw new Error(`Missing or incomplete model file: ${name}`)
    }
    if (createHash('sha256').update(data).digest('hex') !== sha256) {
      throw new Error(`Model file ${name} failed SHA-256 verification`)
    }
    return { name, data }
  })
  onVerified?.()
  const stagingDir = await mkdtemp(`${modelDir}.import-`)
  try {
    for (const { name, data } of verified) {
      await writeFile(join(stagingDir, name), data, { flag: 'wx' })
    }
    await swapInSpeechModelDir(stagingDir, modelDir)
  } finally {
    await rm(stagingDir, { recursive: true, force: true }).catch(() => undefined)
  }
}
