import { expect, it } from 'vitest'
import {
  downloadWebStoreCrx,
  fetchWebStoreIconDataUrl
} from './browser-extension-webstore-download'

it('rejects CMB store resources before reaching the network', async () => {
  const requests: string[] = []
  const fetcher = async (url: string): Promise<Response> => {
    requests.push(url)
    return new Response(null, { status: 503 })
  }

  const results = await Promise.allSettled([
    downloadWebStoreCrx('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { fetcher }),
    fetchWebStoreIconDataUrl('https://lh3.googleusercontent.com/icon.png', fetcher)
  ])

  expect(requests).toEqual([])
  expect(results.map(({ status }) => status)).toEqual(['rejected', 'rejected'])
})
