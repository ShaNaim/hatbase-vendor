import { describe, expect, it, vi } from 'vitest'
import { cachedFetch, REVALIDATE_SECONDS, tags } from './cache'

function run(options: Parameters<typeof cachedFetch>[0]) {
  const base = vi.fn(async () => new Response('{}'))
  const request = new Request('http://api.test/v1/store/info?x=1', {
    headers: { 'X-Haatbase-Key': 'pk_test_a' },
  })
  void cachedFetch(options, base as unknown as typeof fetch)(request)
  const [url, init] = base.mock.calls[0] as unknown as [string, RequestInit & { next?: unknown }]
  return { url, init }
}

describe('cachedFetch', () => {
  it('passes the URL, method and headers through and adds tags and a revalidate time', () => {
    const { url, init } = run({ tags: [tags.store, tags.product('a-b')] })
    expect(url).toBe('http://api.test/v1/store/info?x=1')
    expect(init.method).toBe('GET')
    expect(new Headers(init.headers).get('x-haatbase-key')).toBe('pk_test_a')
    expect(init.next).toEqual({ tags: ['store', 'product:a-b'], revalidate: REVALIDATE_SECONDS })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('never caches a no-store request', () => {
    const { init } = run({ noStore: true })
    expect(init.cache).toBe('no-store')
    expect(init.next).toBeUndefined()
  })
})

describe('revalidation tags', () => {
  it('names a tag the storefront fetches use, for every area a staff write refreshes', async () => {
    const { REVALIDATION } = await import('@/lib/session/revalidation')
    expect(REVALIDATION.store).toEqual([tags.store])
    expect(REVALIDATION.pages).toEqual([tags.pages])
  })
})
