import { describe, expect, it } from 'vitest'
import { fail, ok } from './errors'
import { buildSitemap, collectProductSlugs } from './sitemap-data'
import type { Category, ProductList, StoreInfo } from './types'

const page = (slugs: string[], next: string | null): ProductList =>
  ({
    data: slugs.map((slug) => ({ slug })),
    pageInfo: { nextCursor: next, hasMore: next !== null },
  }) as unknown as ProductList

describe('collectProductSlugs', () => {
  it('follows cursors until the last page', async () => {
    const seen: (string | undefined)[] = []
    const r = await collectProductSlugs(async (cursor) => {
      seen.push(cursor)
      return ok(cursor === undefined ? page(['a', 'b'], 'c1') : page(['c'], null))
    })
    expect(r).toEqual({ slugs: ['a', 'b', 'c'], complete: true })
    expect(seen).toEqual([undefined, 'c1'])
  })
  it('keeps what it has when a page fails', async () => {
    let n = 0
    const r = await collectProductSlugs(async () =>
      n++ === 0 ? ok(page(['a'], 'x')) : fail({ kind: 'unavailable', requestId: undefined }),
    )
    expect(r).toEqual({ slugs: ['a'], complete: false })
  })
  it('stops at the page cap', async () => {
    let calls = 0
    const r = await collectProductSlugs(async () => {
      calls++
      return ok(page([`p${calls}`], 'more'))
    }, 3)
    expect(calls).toBe(3)
    expect(r.complete).toBe(false)
  })
})

describe('buildSitemap', () => {
  const info = {
    maintenanceMode: false,
    policies: { returns: '<p>x</p>', shipping: '', privacy: null, terms: null },
    translations: {},
    pages: [{ slug: 'about', title: 'About' }],
  } as unknown as StoreInfo
  const cats = [
    { slug: 'clay', children: [{ slug: 'pots', children: [] }] },
  ] as unknown as Category[]

  it('lists both languages with alternates for everything the API returned', () => {
    const urls = buildSitemap({
      site: 'https://x.test',
      info: ok(info),
      categories: ok(cats),
      productSlugs: ['p1'],
    }).map((e) => e.url)
    for (const path of [
      '',
      '/shop',
      '/contact',
      '/policies/returns',
      '/pages/about',
      '/category/clay',
      '/category/pots',
      '/product/p1',
    ]) {
      expect(urls).toContain(`https://x.test/en${path}`)
      expect(urls).toContain(`https://x.test/bn${path}`)
    }
    expect(urls).not.toContain('https://x.test/en/policies/shipping')
  })
  it('gives a minimal sitemap when the API failed', () => {
    const down = fail({ kind: 'unavailable', requestId: undefined })
    const urls = buildSitemap({
      site: 'https://x.test',
      info: down,
      categories: down,
      productSlugs: [],
    }).map((e) => e.url)
    expect(urls).toEqual([
      'https://x.test/en',
      'https://x.test/bn',
      'https://x.test/en/shop',
      'https://x.test/bn/shop',
    ])
  })
})
