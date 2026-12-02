import { unwrap } from '../../src/lib/haatbase/errors'
import { createSecretClient } from '../../src/lib/haatbase/secret-client'
import type { ProductView } from './seed-logic'

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }
export type Body = Record<string, unknown>

export type CategoryRow = { id: string; slug: string }
export type CollectionRow = {
  id: string
  slug: string
  translations?: Record<string, Record<string, string | undefined>>
}
export type ProductRow = { id: string; slug: string }
export type ProductDetail = ProductView & { slug: string }
export type MediaRow = {
  id: string
  originalName: string
  purpose: string
  status: 'pending_upload' | 'processing' | 'ready' | 'failed'
  error?: string | null
}
export type Presigned = {
  media: MediaRow
  upload: { url: string; headers: Record<string, string> }
}
export type ShippingZoneRow = { id: string; name: string; rates: { id: string; name: string }[] }

/** Everything the seed needs from the API. The real one wraps the secret-key client; tests use a fake. */
export interface SeedApi {
  entitlements(): Promise<Record<string, number | boolean | string>>
  listCategories(): Promise<CategoryRow[]>
  createCategory(body: Body): Promise<CategoryRow>
  listCollections(): Promise<CollectionRow[]>
  createCollection(body: Body): Promise<CollectionRow>
  updateCollection(id: string, body: Body): Promise<void>
  collectionMembers(collectionId: string): Promise<string[]>
  setCollectionProducts(collectionId: string, productIds: string[]): Promise<void>
  listProducts(): Promise<ProductRow[]>
  getProduct(id: string): Promise<ProductDetail>
  createProduct(body: Body): Promise<ProductDetail>
  setOptions(id: string, options: { name: string; values: string[] }[]): Promise<ProductDetail>
  patchVariant(id: string, variantId: string, body: Body): Promise<void>
  setProductMedia(
    id: string,
    items: { mediaId: string; alt: string; position: number }[],
  ): Promise<void>
  listMedia(purpose: 'product' | 'store_asset'): Promise<MediaRow[]>
  presignUpload(body: Body): Promise<Presigned>
  putBytes(upload: Presigned['upload'], bytes: Uint8Array): Promise<void>
  completeUpload(id: string): Promise<MediaRow>
  getMedia(id: string): Promise<MediaRow>
  getStore(): Promise<Record<string, unknown>>
  patchStore(body: Body): Promise<void>
  listPages(): Promise<{ id: string; slug: string }[]>
  createPage(body: Body): Promise<void>
  listZones(): Promise<ShippingZoneRow[]>
  createZone(body: Body): Promise<ShippingZoneRow>
  createRate(zoneId: string, body: Body): Promise<void>
  listCoupons(): Promise<{ id: string; code: string }[]>
  createCoupon(body: Body): Promise<void>
}

// The generated client has strict body types; the seed builds bodies as plain objects.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

async function all<T>(
  page: (
    cursor?: string,
  ) => Promise<{ data: T[]; pageInfo?: { nextCursor: string | null; hasMore: boolean } }>,
): Promise<T[]> {
  const out: T[] = []
  let cursor: string | undefined
  for (;;) {
    const r = await page(cursor)
    out.push(...r.data)
    if (!r.pageInfo?.hasMore || !r.pageInfo.nextCursor) return out
    cursor = r.pageInfo.nextCursor
  }
}

export function createSeedApi(apiUrl: string, secretKey: string): SeedApi {
  const c = createSecretClient({ apiUrl, secretKey }) as Any
  const env = { 'Haatbase-Env': 'test' }
  const q = (query: Body, cursor?: string) => ({
    params: { query: { limit: 100, ...(cursor ? { cursor } : {}), ...query }, header: env },
  })

  return {
    async entitlements() {
      const r = await unwrap<Any>(c.GET('/v1/admin/entitlements', { params: { header: env } }))
      return Object.fromEntries(
        (r.data as { key: string; value: number | boolean | string }[]).map((e) => [
          e.key,
          e.value,
        ]),
      )
    },
    async listCategories() {
      const r = await unwrap<Any>(
        c.GET('/v1/admin/categories', { params: { query: { tree: true }, header: env } }),
      )
      const flat: CategoryRow[] = []
      const walk = (nodes: Any[]) =>
        nodes.forEach((n) => (flat.push({ id: n.id, slug: n.slug }), walk(n.children ?? [])))
      walk(r.data)
      return flat
    },
    async createCategory(body) {
      return (await unwrap<Any>(c.POST('/v1/admin/categories', { body, params: { header: env } })))
        .data
    },
    async listCollections() {
      return all<Any>((cursor) => unwrap<Any>(c.GET('/v1/admin/collections', q({}, cursor))))
    },
    async createCollection(body) {
      return (await unwrap<Any>(c.POST('/v1/admin/collections', { body, params: { header: env } })))
        .data
    },
    async updateCollection(id, body) {
      await unwrap<Any>(
        c.PATCH('/v1/admin/collections/{id}', { params: { path: { id }, header: env }, body }),
      )
    },
    async collectionMembers(collectionId) {
      const rows = await all<Any>((cursor) =>
        unwrap<Any>(c.GET('/v1/admin/products', q({ collectionId }, cursor))),
      )
      return rows.map((p) => p.id)
    },
    async setCollectionProducts(id, productIds) {
      await unwrap<Any>(
        c.PUT('/v1/admin/collections/{id}/products', {
          params: { path: { id }, header: env },
          body: { productIds },
        }),
      )
    },
    async listProducts() {
      return all<Any>((cursor) => unwrap<Any>(c.GET('/v1/admin/products', q({}, cursor))))
    },
    async getProduct(id) {
      return (
        await unwrap<Any>(
          c.GET('/v1/admin/products/{id}', { params: { path: { id }, header: env } }),
        )
      ).data
    },
    async createProduct(body) {
      return (await unwrap<Any>(c.POST('/v1/admin/products', { body, params: { header: env } })))
        .data
    },
    async setOptions(id, options) {
      return (
        await unwrap<Any>(
          c.PUT('/v1/admin/products/{id}/options', {
            params: { path: { id }, header: env },
            body: { options },
          }),
        )
      ).data
    },
    async patchVariant(id, vid, body) {
      await unwrap<Any>(
        c.PATCH('/v1/admin/products/{id}/variants/{vid}', {
          params: { path: { id, vid }, header: env },
          body,
        }),
      )
    },
    async setProductMedia(id, items) {
      await unwrap<Any>(
        c.PUT('/v1/admin/products/{id}/media', {
          params: { path: { id }, header: env },
          body: items,
        }),
      )
    },
    async listMedia(purpose) {
      return all<Any>((cursor) => unwrap<Any>(c.GET('/v1/admin/media', q({ purpose }, cursor))))
    },
    async presignUpload(body) {
      return (
        await unwrap<Any>(c.POST('/v1/admin/media/uploads', { body, params: { header: env } }))
      ).data
    },
    async putBytes(upload, bytes) {
      // Exactly the bytes and headers the API announced; no extra headers, no auth.
      let response: Response
      try {
        response = await fetch(upload.url, {
          method: 'PUT',
          headers: upload.headers,
          body: bytes as BodyInit,
        })
      } catch (cause) {
        const { errorFromNetwork } = await import('../../src/lib/haatbase/errors')
        throw errorFromNetwork(cause)
      }
      if (!response.ok) {
        const { HaatbaseError } = await import('../../src/lib/haatbase/errors')
        throw new HaatbaseError({
          status: response.status,
          code: 'UPLOAD_PUT_FAILED',
          message: `The storage server answered ${response.status} to the upload PUT. Bucket CORS and the storage address are the usual causes.`,
        })
      }
    },
    async completeUpload(id) {
      return (
        await unwrap<Any>(
          c.POST('/v1/admin/media/{id}/complete', { params: { path: { id }, header: env } }),
        )
      ).data
    },
    async getMedia(id) {
      return (
        await unwrap<Any>(c.GET('/v1/admin/media/{id}', { params: { path: { id }, header: env } }))
      ).data
    },
    async getStore() {
      return (await unwrap<Any>(c.GET('/v1/admin/store', { params: { header: env } }))).data
    },
    async patchStore(body) {
      await unwrap<Any>(c.PATCH('/v1/admin/store', { body, params: { header: env } }))
    },
    async listPages() {
      return all<Any>((cursor) => unwrap<Any>(c.GET('/v1/admin/pages', q({}, cursor))))
    },
    async createPage(body) {
      await unwrap<Any>(c.POST('/v1/admin/pages', { body, params: { header: env } }))
    },
    async listZones() {
      return all<Any>((cursor) => unwrap<Any>(c.GET('/v1/admin/shipping-zones', q({}, cursor))))
    },
    async createZone(body) {
      return (
        await unwrap<Any>(c.POST('/v1/admin/shipping-zones', { body, params: { header: env } }))
      ).data
    },
    async createRate(zoneId, body) {
      await unwrap<Any>(
        c.POST('/v1/admin/shipping-zones/{id}/rates', {
          params: { path: { id: zoneId }, header: env },
          body,
        }),
      )
    },
    async listCoupons() {
      return all<Any>((cursor) => unwrap<Any>(c.GET('/v1/admin/coupons', q({}, cursor))))
    },
    async createCoupon(body) {
      await unwrap<Any>(c.POST('/v1/admin/coupons', { body, params: { header: env } }))
    },
  }
}
