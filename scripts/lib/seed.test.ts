import { describe, expect, it, vi } from 'vitest'
import { categories } from '../catalog/categories'
import { products } from '../catalog/products'
import { checkSecretKey } from '../seed-catalog'
import { FakeApi, apiError } from './fake-api'
import { catalogImageFiles, runSeed, type SeedOptions } from './seed'
import {
  Summary,
  buildStorePatch,
  classifyError,
  describePlanLimit,
  findVariant,
  mergeSection,
  planProductWork,
  retrying,
  stable,
  variantSku,
  withRetry,
} from './seed-logic'

const options = (over: Partial<SeedOptions> = {}): SeedOptions => ({
  force: false,
  skipImages: false,
  log: () => undefined,
  sleep: async () => undefined,
  now: (() => {
    let t = 0
    return () => (t += 1000)
  })(),
  readImage: async () => new Uint8Array([1, 2, 3]),
  imageFiles: catalogImageFiles(),
  imageTimeoutMs: 30_000,
  ...over,
})

describe('runSeed against a fake API', () => {
  it('creates everything, then a second run creates nothing', async () => {
    const api = new FakeApi()
    const first = await runSeed(api, options())
    expect(first.hasFailures).toBe(false)
    expect(api.products).toHaveLength(products.length)
    expect(api.categories).toHaveLength(categories.length)
    expect(api.pages.map((p) => p.slug).sort()).toEqual(['about', 'faq'])
    expect(api.zones.map((z) => z.name)).toEqual(['Inside Dhaka', 'Outside Dhaka'])
    expect(api.zones.every((z) => z.rates.length === 1)).toBe(true)
    expect(api.coupons).toHaveLength(1)
    expect(api.store.supportedLocales).toEqual(['en', 'bn'])
    expect(api.store.logoMediaId).toBeTruthy()
    // Variants of an optioned product were configured.
    const pot = api.products.find((p) => p.slug === 'terracotta-planter-pot')!
    expect(pot.variants.map((v) => v.sku)).toEqual(['MM-POT-SMA', 'MM-POT-MED', 'MM-POT-LAR'])
    expect(pot.media).toHaveLength(2)

    const writes = api.calls.length
    const second = await runSeed(api, options())
    expect(second.createdNothing).toBe(true)
    expect(second.hasFailures).toBe(false)
    expect(
      api.calls.slice(writes).filter((c) => /^(create|patch|set|presign|put|complete)/.test(c)),
    ).toEqual([])
  })

  it('resumes a half-finished product: adds missing variants and images, creates nothing else', async () => {
    const api = new FakeApi()
    await runSeed(api, options())
    const mug = api.products.find((p) => p.slug === 'handmade-clay-mug')!
    mug.variants.forEach((v) => (v.sku = null))
    mug.media = []
    api.calls = []
    const summary = await runSeed(api, options())
    expect(mug.variants.every((v) => v.sku)).toBe(true)
    expect(mug.media).toHaveLength(2)
    expect(api.count('patchVariant')).toBe(2)
    expect(api.count('createProduct')).toBe(0)
    expect(summary.notes.join(' ')).toMatch(/Resumed a half-finished product: handmade-clay-mug/)
  })

  it('resumes after a failure between creating a product and setting its options', async () => {
    const api = new FakeApi()
    api.failures.set('setOptions', [
      apiError(500, 'INTERNAL'),
      apiError(500, 'INTERNAL'),
      apiError(500, 'INTERNAL'),
    ])
    const first = await runSeed(api, options())
    expect(first.hasFailures).toBe(true)
    const second = await runSeed(api, options())
    expect(second.hasFailures).toBe(false)
    const pot = api.products.find((p) => p.slug === 'terracotta-planter-pot')!
    expect(pot.variants.every((v) => v.sku)).toBe(true)
  })

  it('reports a products plan limit, stops creating products, and carries on', async () => {
    const api = new FakeApi()
    api.productLimit = 3
    const s = await runSeed(api, options())
    expect(api.products).toHaveLength(3)
    expect(s.hasFailures).toBe(false)
    expect(s.sections.get('products')).toMatchObject({ created: 3, limited: 22 })
    expect(s.notes.join(' ')).toMatch(/limit was reached while creating .*products\.max: limit 3/)
    expect(api.pages).toHaveLength(2)
    expect(api.coupons).toHaveLength(1)
  })

  it('drops translations when the plan has no multi-language, and says so', async () => {
    const api = new FakeApi()
    api.ent = { 'multi_language.enabled': false }
    const s = await runSeed(api, options())
    expect(s.hasFailures).toBe(false)
    expect(api.categories.every((c) => !('translations' in c.body))).toBe(true)
    expect(api.store.supportedLocales).toEqual(['en'])
    expect(s.notes.join(' ')).toMatch(/no multi-language/)
  })

  it('falls back when the first write is refused with FEATURE_NOT_IN_PLAN', async () => {
    const api = new FakeApi() // entitlements claim multi-language, creates refuse it
    api.ent = { 'multi_language.enabled': true }
    api.failures.set('createCategory', [apiError(403, 'FEATURE_NOT_IN_PLAN')])
    const s = await runSeed(api, options())
    expect(s.hasFailures).toBe(false)
    expect(api.categories).toHaveLength(categories.length)
    expect(api.categories.every((c) => !('translations' in c.body))).toBe(true)
    expect(api.products.every((p) => !('translations' in p.body))).toBe(true)
  })

  it('creates collections with Bengali text and fills it in on older ones', async () => {
    const api = new FakeApi()
    await runSeed(api, options())
    expect(api.collections.every((c) => c.translations?.bn?.title)).toBe(true)

    // Collections made before the API took translations have none.
    for (const c of api.collections) c.translations = {}
    api.calls.length = 0
    const s = await runSeed(api, options())
    expect(s.hasFailures).toBe(false)
    expect(api.calls.filter((c) => c === 'updateCollection')).toHaveLength(api.collections.length)
    expect(api.collections.every((c) => c.translations?.bn?.title)).toBe(true)

    // A third run leaves them alone; --force writes them again.
    api.calls.length = 0
    await runSeed(api, options())
    expect(api.calls).not.toContain('updateCollection')
    await runSeed(api, options({ force: true }))
    expect(api.calls).toContain('updateCollection')
  })

  it('sets the store locales before sending Bengali text', async () => {
    const api = new FakeApi()
    const s = await runSeed(api, options())
    expect(s.hasFailures).toBe(false) // the fake rejects translations while only en is supported
    expect(api.calls.indexOf('patchStore')).toBeLessThan(api.calls.indexOf('createCategory'))
  })

  it('keeps store sections the vendor already filled, fills blank fields, and --force overwrites', async () => {
    const api = new FakeApi()
    api.store.tagline = 'Our own tagline'
    api.store.contact = {
      email: 'owner@own.example',
      phone: '+8801811111111',
      whatsapp: null,
      address: null,
      mapsUrl: null,
    }
    api.store.theme = { primaryColor: '#000000', accentColor: null, removePlatformBranding: false }
    await runSeed(api, options())
    expect(api.store.tagline).toBe('Our own tagline')
    expect(api.store.contact).toMatchObject({ email: 'owner@own.example', phone: '+8801811111111' })
    expect((api.store.contact as { address: string }).address).toMatch(/fictional/)
    expect(api.store.theme as { primaryColor: string; accentColor: string }).toMatchObject({
      primaryColor: '#000000',
      accentColor: '#2c3a8c',
    })
    await runSeed(api, options({ force: true }))
    expect(api.store.tagline).toBe('Clay, jute and kantha, made by hand.')
    expect((api.store.contact as { email: string }).email).toBe('hello@matiandmoni.example')
  })

  it('does not re-upload images that exist, and re-uses a half-uploaded one', async () => {
    const api = new FakeApi()
    await runSeed(api, options())
    const uploads = api.count('presignUpload')
    api.calls = []
    await runSeed(api, options())
    expect(api.count('presignUpload')).toBe(0)
    expect(uploads).toBe(catalogImageFiles().length)
  })

  it('says the worker is needed when images never become ready', async () => {
    const api = new FakeApi()
    api.polls = Infinity
    const s = await runSeed(api, options({ imageTimeoutMs: 5000 }))
    expect(s.notes.join(' ')).toMatch(/pnpm dev:worker/)
    expect(s.hasFailures).toBe(true)
    // Products are still created, just without pictures.
    expect(api.products).toHaveLength(products.length)
    expect(api.products.every((p) => p.media.length === 0)).toBe(true)
  })

  it('skips images with skipImages', async () => {
    const api = new FakeApi()
    const s = await runSeed(api, options({ skipImages: true }))
    expect(api.count('presignUpload')).toBe(0)
    expect(s.hasFailures).toBe(false)
  })
})

describe('retry', () => {
  it('waits for Retry-After on 429 and then succeeds', async () => {
    const sleeps: number[] = []
    const fn = vi
      .fn()
      .mockRejectedValueOnce(apiError(429, 'RATE_LIMITED', undefined, 7))
      .mockResolvedValue('ok')
    const r = await withRetry(fn, { sleep: async (ms) => void sleeps.push(ms) })
    expect(r).toBe('ok')
    expect(sleeps).toEqual([7000])
  })
  it('caps the wait, and gives up after the maximum', async () => {
    const sleeps: number[] = []
    const fn = vi.fn().mockRejectedValue(apiError(429, 'RATE_LIMITED', undefined, 9999))
    await expect(
      withRetry(fn, {
        sleep: async (ms) => void sleeps.push(ms),
        maxRateLimitRetries: 2,
        maxWaitSeconds: 60,
      }),
    ).rejects.toMatchObject({ status: 429 })
    expect(sleeps).toEqual([60000, 60000])
    expect(fn).toHaveBeenCalledTimes(3)
  })
  it('retries a transient failure twice, never a 400 or 402', async () => {
    const fn = vi.fn().mockRejectedValue(apiError(503, 'X'))
    await expect(withRetry(fn, { sleep: async () => undefined })).rejects.toBeDefined()
    expect(fn).toHaveBeenCalledTimes(3)
    for (const status of [400, 402, 403, 404, 409, 422]) {
      const f = vi.fn().mockRejectedValue(apiError(status, 'X'))
      await expect(withRetry(f, { sleep: async () => undefined })).rejects.toBeDefined()
      expect(f).toHaveBeenCalledTimes(1)
    }
  })
  it('wraps every method of an api', async () => {
    const api = {
      get: vi
        .fn()
        .mockRejectedValueOnce(apiError(429, 'R', undefined, 1))
        .mockResolvedValue(5),
      value: 3,
    }
    const wrapped = retrying(api, { sleep: async () => undefined })
    expect(await wrapped.get()).toBe(5)
    expect(wrapped.value).toBe(3)
  })
})

describe('seed logic', () => {
  it('classifies errors', () => {
    expect(classifyError(apiError(402, 'PLAN_LIMIT_REACHED'))).toBe('plan_limit')
    expect(classifyError(apiError(403, 'FEATURE_NOT_IN_PLAN'))).toBe('feature_not_in_plan')
    expect(classifyError(apiError(429, 'X'))).toBe('rate_limited')
    expect(classifyError(apiError(0, 'NETWORK_ERROR'))).toBe('transient')
    expect(classifyError(apiError(409, 'PRODUCT_SLUG_TAKEN'))).toBe('conflict')
    expect(classifyError(apiError(402, 'OTHER'))).toBe('other')
    expect(classifyError(new Error('x'))).toBe('other')
  })
  it('describes a plan limit with its key', () => {
    expect(
      describePlanLimit(
        'products',
        apiError(402, 'PLAN_LIMIT_REACHED', { key: 'products.max', limit: 100, usage: 100 }),
      ),
    ).toMatch(/products\.max: limit 100, in use 100/)
  })
  it('plans the work left on a product', () => {
    const finished = {
      id: 'p',
      options: [{ name: 'Size' }],
      variants: [{ id: 'v', sku: 'A', optionValues: [] }],
      media: [{}],
    }
    expect(planProductWork(finished, { options: true, images: true })).toEqual({
      setOptions: false,
      variantsToConfigure: [],
      needsMedia: false,
    })
    const half = {
      id: 'p',
      options: [],
      variants: [{ id: 'v', sku: null, optionValues: [] }],
      media: [],
    }
    expect(planProductWork(half, { options: true, images: true })).toMatchObject({
      setOptions: true,
      needsMedia: true,
    })
    expect(planProductWork(half, { options: false, images: false })).toEqual({
      setOptions: false,
      variantsToConfigure: [],
      needsMedia: false,
    })
  })
  it('finds variants by option values and builds readable SKUs', () => {
    const variants = [
      {
        id: '1',
        sku: null,
        optionValues: [
          { optionName: 'Size', value: 'Small' },
          { optionName: 'Colour', value: 'Red' },
        ],
      },
      {
        id: '2',
        sku: null,
        optionValues: [
          { optionName: 'Size', value: 'Large' },
          { optionName: 'Colour', value: 'Red' },
        ],
      },
    ]
    expect(findVariant(variants, ['Size', 'Colour'], ['Large', 'Red'])?.id).toBe('2')
    expect(findVariant(variants, ['Size', 'Colour'], ['Large', 'Blue'])).toBeUndefined()
    expect(variantSku('MM-MUG', ['Indigo glaze'])).toBe('MM-MUG-IND')
    expect(variantSku('MM-MAT', ['60 cm'])).toBe('MM-MAT-60C')
  })
  it('merges sections without touching what is set, order-independently', () => {
    expect(
      mergeSection('contact', { email: 'a', phone: null }, { email: 'b', phone: 'p' }, false),
    ).toEqual({ email: 'a', phone: 'p' })
    expect(
      mergeSection('contact', { email: 'a', phone: 'p' }, { email: 'b', phone: 'q' }, false),
    ).toBeNull()
    expect(mergeSection('contact', { email: 'a' }, { email: 'b' }, true)).toEqual({ email: 'b' })
    expect(
      mergeSection('translations', { bn: { a: '1', b: '2' } }, { bn: { b: '2', a: '1' } }, false),
    ).toBeNull()
    expect(
      mergeSection(
        'checkout',
        { codEnabled: true, codConfirmation: 'off', reservationExpiryMinutes: 60 },
        { codEnabled: true, codConfirmation: 'whatsapp_otp', reservationExpiryMinutes: 30 },
        false,
      ),
    ).toMatchObject({ codConfirmation: 'whatsapp_otp' })
    expect(stable({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(stable({ a: [2, { c: 2, d: 1 }], b: 1 }))
  })
  it('builds a store patch that fills only blank scalars and sections', () => {
    const { patch, filled } = buildStorePatch({
      current: {
        tagline: 'mine',
        description: null,
        supportedLocales: ['en'],
        social: { facebook: 'https://f' },
      },
      desired: {
        tagline: 'ours',
        description: 'd',
        supportedLocales: ['en', 'bn'],
        social: { facebook: 'https://x', instagram: 'https://i' },
      },
      force: false,
    })
    expect(patch).toEqual({
      description: 'd',
      supportedLocales: ['en', 'bn'],
      social: { facebook: 'https://f', instagram: 'https://i' },
    })
    expect(filled).toEqual(['description', 'supportedLocales', 'social'])
  })
  it('summarises and says whether anything was created', () => {
    const s = new Summary()
    s.skipped('x')
    expect(s.createdNothing).toBe(true)
    s.created('x')
    s.failed('x', 'a', 'why')
    expect(s.createdNothing).toBe(false)
    expect(s.hasFailures).toBe(true)
    expect(s.format()).toMatch(/created 1, skipped 1, failed 1/)
  })
})

describe('checkSecretKey', () => {
  it('accepts only sk_test_ keys', () => {
    expect(checkSecretKey('sk_test_abc')).toBeNull()
    expect(checkSecretKey('sk_live_abc')).toMatch(/LIVE/)
    expect(checkSecretKey('pk_test_abc')).toMatch(/sk_test_/)
    expect(checkSecretKey(undefined)).toMatch(/not set/)
  })
})
