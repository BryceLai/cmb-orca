import { expect, it, vi } from 'vitest'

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
