import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { setMainHttpClient } from '../network/http-client'
import { createRevisionClock } from '../runtime/events/revisioned-state'
import { ManagedRuntimeInstallation } from '../node-runtime/managed-runtime-installation'
import { KIMI_MANAGED_CLI } from './kimi-managed-runtime'

it('keeps a previously installed Kimi usable without looking up a release or accepting installs', async () => {
  const dataDirectory = await mkdtemp(join(tmpdir(), 'orca-kimi-offline-'))
  const requests: string[] = []
  setMainHttpClient({
    fetch: async (url) => {
      requests.push(url)
      return new Response(null, { status: 503 })
    },
    proxySession: () => null
  })
  try {
    const { runtime, executable } = KIMI_MANAGED_CLI
    const release = join(runtime.root(dataDirectory), '2.5.0')
    await mkdir(release, { recursive: true })
    const binary = executable(release)
    await writeFile(binary, 'old cli', { mode: 0o755 })
    await writeFile(
      join(release, '.install-complete.json'),
      JSON.stringify({
        releaseId: 'a'.repeat(64),
        version: '2.5.0',
        platform: process.platform,
        arch: process.arch,
        members: [{ path: process.platform === 'win32' ? 'kimi.exe' : 'kimi', bytes: 7 }]
      })
    )
    const installation = new ManagedRuntimeInstallation('kimi', runtime, {
      dataDirectory,
      program: 'cli',
      revisions: createRevisionClock(),
      findExternal: async () => false,
      fence: (work) => work()
    })

    await installation.updateIfBehind()
    expect(await installation.status()).toMatchObject({
      source: 'managed',
      installedVersion: '2.5.0',
      available: false
    })
    expect(() => installation.install()).toThrow(
      `Kimi Code is not available on ${process.platform} ${process.arch}.`
    )
    expect(requests).toEqual([])
  } finally {
    setMainHttpClient(null)
    await rm(dataDirectory, { recursive: true, force: true })
  }
})
