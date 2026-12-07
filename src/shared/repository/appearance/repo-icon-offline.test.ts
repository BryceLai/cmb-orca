import { expect, it, vi } from 'vitest'
import { faviconUrlFromWebsite, githubAvatarIcon, repoIconImageSrc } from './repo-icon'

vi.mock('../../orca-profiles/background-public-requests-enabled', () => ({
  BACKGROUND_PUBLIC_REQUESTS_ENABLED: false
}))

it('does not render new or saved public repository images in CMB', () => {
  expect(githubAvatarIcon({ owner: 'acme', repo: 'widget' })).toBeNull()
  expect(
    repoIconImageSrc({ type: 'image', source: 'github', src: 'https://github.com/acme.png' })
  ).toBeNull()
  expect(faviconUrlFromWebsite('intranet.example')).toBeNull()
  expect(
    repoIconImageSrc({
      type: 'image',
      source: 'favicon',
      src: 'https://www.google.com/s2/favicons?domain=intranet.example&sz=64'
    })
  ).toBeNull()
  expect(
    repoIconImageSrc(
      githubAvatarIcon({
        owner: 'acme',
        repo: 'widget',
        host: 'git.intranet.example'
      })
    )
  ).toBe('https://git.intranet.example/acme.png?size=64')
})
