import { expect, it, vi } from 'vitest'
import { nonInteractiveGhEnv } from './gh-child-environment'

vi.mock('../../../../shared/orca-profiles/background-public-requests-enabled', () => ({
  BACKGROUND_PUBLIC_REQUESTS_ENABLED: false
}))

it('rejects public or unqualified GitHub calls before resolving the CLI', async () => {
  const { ghExecFileAsync } = await import('./gh-exec-file')
  for (const args of [
    ['pr', 'list', '--repo', 'owner/repo'],
    ['pr', 'list', '--repo', 'https://github.com/owner/repo'],
    ['api', '--hostname', 'github.com', 'user'],
    ['api', '--hostname', 'git.intranet', 'https://api.github.com/user']
  ]) {
    await expect(ghExecFileAsync(args)).rejects.toMatchObject({
      code: 'CMB_PUBLIC_GITHUB_DISABLED'
    })
  }
})

it('keeps the internal GitHub child offline for update and telemetry traffic', () => {
  const child = nonInteractiveGhEnv({ GH_TELEMETRY: 'true', WSLENV: 'PATH/l:GH_TELEMETRY/w' }, true)
  expect(child).toMatchObject({
    GH_TELEMETRY: 'false',
    GH_NO_UPDATE_NOTIFIER: '1',
    GH_NO_EXTENSION_UPDATE_NOTIFIER: '1'
  })
  expect(child.WSLENV?.split(':')).toEqual([
    'PATH/l',
    'GH_TELEMETRY/u',
    'GH_NO_UPDATE_NOTIFIER/u',
    'GH_NO_EXTENSION_UPDATE_NOTIFIER/u'
  ])
})
