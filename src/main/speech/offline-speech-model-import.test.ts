import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { installOfflineSpeechModels } from './offline-speech-model-import'

it('keeps the existing pair when the VAD has the expected size but the wrong SHA-256', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-offline-speech-'))
  try {
    const modelDir = join(root, 'sensevoice')
    await mkdir(modelDir)
    await writeFile(join(modelDir, 'sense.gguf'), 'old sense')
    await writeFile(join(modelDir, 'vad.gguf'), 'old vad')
    const zipPath = join(root, 'models.zip')
    const files = [
      {
        name: 'sense.gguf',
        sizeBytes: 3,
        sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      },
      {
        name: 'vad.gguf',
        sizeBytes: 3,
        sha256: '2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae'
      }
    ]
    await writeFile(zipPath, zipSync({ 'sense.gguf': strToU8('abc'), 'vad.gguf': strToU8('bar') }))
    await expect(installOfflineSpeechModels(zipPath, modelDir, files)).rejects.toThrow(
      /vad\.gguf.*SHA-256/
    )
    expect(await readFile(join(modelDir, 'sense.gguf'), 'utf8')).toBe('old sense')
    expect(await readFile(join(modelDir, 'vad.gguf'), 'utf8')).toBe('old vad')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
