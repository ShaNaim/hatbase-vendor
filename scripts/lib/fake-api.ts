import { HaatbaseError } from '../../src/lib/haatbase/errors'
import type { Body, CategoryRow, MediaRow, ProductDetail, SeedApi } from './seed-api'
import { cartesian } from './seed-logic'

let n = 0
const id = (p: string) => `${p}-${++n}`

export const apiError = (status: number, code: string, details?: unknown, retryAfter?: number) =>
  new HaatbaseError({ status, code, message: code, details, retryAfter })

/** In-memory stand-in for the admin API, just enough for the seed's logic. */
export class FakeApi implements SeedApi {
  calls: string[] = []
  categories: (CategoryRow & { body: Body })[] = []
  collections: {
    id: string
    slug: string
    members: string[]
    translations?: Record<string, Record<string, string>>
  }[] = []
  products: (ProductDetail & { body: Body })[] = []
  media: MediaRow[] = []
  pages: { id: string; slug: string }[] = []
  zones: { id: string; name: string; rates: { id: string; name: string }[] }[] = []
  coupons: { id: string; code: string }[] = []
  store: Record<string, unknown> = {
    tagline: null,
    description: null,
    logoMediaId: null,
    faviconMediaId: null,
    bannerMediaId: null,
    ogMediaId: null,
    contact: {
      email: 'a@b.co',
      phone: '+8801700000000',
      whatsapp: null,
      address: null,
      mapsUrl: null,
    },
    businessHours: {},
    social: {},
    policies: {},
    seo: {},
    theme: {},
    announcementBar: { enabled: false, text: null, url: null },
    checkout: { codEnabled: true, codConfirmation: 'off', reservationExpiryMinutes: 60 },
    translations: {},
    supportedLocales: ['en'],
  }
  ent: Record<string, number | boolean | string> = { 'multi_language.enabled': true }
  /** Failures to throw once, keyed by `method:resource`. */
  failures = new Map<string, Error[]>()
  /** How many getMedia polls before an upload is ready; Infinity = never. */
  polls = 0
  private pollCount = new Map<string, number>()
  productLimit = Infinity

  private maybeFail(key: string) {
    this.calls.push(key)
    const q = this.failures.get(key)
    if (q?.length) throw q.shift()
  }
  count(prefix: string) {
    return this.calls.filter((c) => c.startsWith(prefix)).length
  }

  async entitlements() {
    return this.ent
  }
  async listCategories() {
    return this.categories
  }
  async createCategory(body: Body) {
    this.maybeFail('createCategory')
    if (body.translations && !this.ent['multi_language.enabled'])
      throw apiError(403, 'FEATURE_NOT_IN_PLAN')
    const locales = this.store.supportedLocales as string[]
    if (body.translations && locales.length < 2) throw apiError(400, 'VALIDATION_ERROR')
    const row = { id: id('cat'), slug: body.slug as string, body }
    this.categories.push(row)
    return row
  }
  async listCollections() {
    return this.collections
  }
  async createCollection(body: Body) {
    this.maybeFail('createCollection')
    if (body.translations && !this.ent['multi_language.enabled'])
      throw apiError(403, 'FEATURE_NOT_IN_PLAN')
    const row = {
      id: id('col'),
      slug: body.slug as string,
      members: [],
      translations: (body.translations as Record<string, Record<string, string>>) ?? {},
    }
    this.collections.push(row)
    return row
  }
  async updateCollection(cid: string, body: Body) {
    this.maybeFail('updateCollection')
    if (body.translations && !this.ent['multi_language.enabled'])
      throw apiError(403, 'FEATURE_NOT_IN_PLAN')
    this.collections.find((c) => c.id === cid)!.translations = body.translations as Record<
      string,
      Record<string, string>
    >
  }
  async collectionMembers(cid: string) {
    return this.collections.find((c) => c.id === cid)!.members
  }
  async setCollectionProducts(cid: string, ids: string[]) {
    this.calls.push('setCollectionProducts')
    this.collections.find((c) => c.id === cid)!.members = ids
  }
  async listProducts() {
    return this.products
  }
  async getProduct(pid: string) {
    return this.products.find((p) => p.id === pid)!
  }
  async createProduct(body: Body) {
    this.maybeFail('createProduct')
    if (this.products.length >= this.productLimit)
      throw apiError(402, 'PLAN_LIMIT_REACHED', {
        key: 'products.max',
        limit: this.productLimit,
        usage: this.products.length,
      })
    if (body.translations && !this.ent['multi_language.enabled'])
      throw apiError(403, 'FEATURE_NOT_IN_PLAN')
    const p = {
      id: id('prod'),
      slug: body.slug as string,
      options: [],
      variants: [{ id: id('var'), sku: (body.sku as string) ?? null, optionValues: [] }],
      media: [],
      body,
    } as ProductDetail & { body: Body }
    this.products.push(p)
    return p
  }
  async setOptions(pid: string, options: { name: string; values: string[] }[]) {
    this.maybeFail('setOptions')
    const p = this.products.find((x) => x.id === pid)!
    p.options = options.map((o) => ({ name: o.name }))
    p.variants = cartesian(options).map((values) => ({
      id: id('var'),
      sku: null,
      optionValues: values.map((value, i) => ({ optionName: options[i]!.name, value })),
    }))
    return p
  }
  async patchVariant(pid: string, vid: string, body: Body) {
    this.maybeFail('patchVariant')
    const v = this.products.find((x) => x.id === pid)!.variants.find((x) => x.id === vid)!
    v.sku = body.sku as string
  }
  async setProductMedia(pid: string, items: { mediaId: string }[]) {
    this.maybeFail('setProductMedia')
    this.products.find((x) => x.id === pid)!.media = items
  }
  async listMedia(purpose: 'product' | 'store_asset') {
    return this.media.filter((m) => m.purpose === purpose)
  }
  async presignUpload(body: Body) {
    this.calls.push('presignUpload')
    const media: MediaRow = {
      id: id('media'),
      originalName: body.filename as string,
      purpose: body.purpose as string,
      status: 'pending_upload',
    }
    this.media.push(media)
    return {
      media,
      upload: { url: 'http://storage.test/put', headers: { 'content-type': 'image/webp' } },
    }
  }
  async putBytes() {
    this.calls.push('putBytes')
  }
  async completeUpload(mid: string) {
    this.calls.push('completeUpload')
    const m = this.media.find((x) => x.id === mid)!
    m.status = 'processing'
    return m
  }
  async getMedia(mid: string) {
    const m = this.media.find((x) => x.id === mid)!
    const polls = (this.pollCount.get(mid) ?? 0) + 1
    this.pollCount.set(mid, polls)
    if (m.status === 'processing' && polls > this.polls) m.status = 'ready'
    return m
  }
  async getStore() {
    return JSON.parse(JSON.stringify(this.store)) as Record<string, unknown>
  }
  async patchStore(body: Body) {
    this.maybeFail('patchStore')
    this.store = { ...this.store, ...body }
  }
  async listPages() {
    return this.pages
  }
  async createPage(body: Body) {
    this.maybeFail('createPage')
    this.pages.push({ id: id('page'), slug: body.slug as string })
  }
  async listZones() {
    return this.zones
  }
  async createZone(body: Body) {
    this.maybeFail('createZone')
    const z = { id: id('zone'), name: body.name as string, rates: [] }
    this.zones.push(z)
    return z
  }
  async createRate(zid: string, body: Body) {
    this.maybeFail('createRate')
    this.zones.find((z) => z.id === zid)!.rates.push({ id: id('rate'), name: body.name as string })
  }
  async listCoupons() {
    return this.coupons
  }
  async createCoupon(body: Body) {
    this.maybeFail('createCoupon')
    this.coupons.push({ id: id('coupon'), code: body.code as string })
  }
}
