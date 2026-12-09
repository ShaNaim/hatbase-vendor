import 'server-only'
import { cache } from 'react'
import { connection } from 'next/server'
import { publicEnv } from '@/lib/env/public'
import { unwrap } from '@/lib/haatbase/errors'
import { createPublicClient } from '@/lib/haatbase/public'
import type { HaatbaseClient, PublicClientPaths } from '@/lib/haatbase/client'
import { cachedFetch, tags, type CacheOptions } from './cache'
import { fail, ok, toCatalogError, type Result } from './errors'
import type {
  Category,
  CategoryDetail,
  CollectionDetail,
  ProductDetail,
  ProductList,
  ProductQuery,
  ProductSummary,
  SearchResults,
  StoreInfo,
  StorePage,
} from './types'

type Client = HaatbaseClient<PublicClientPaths>

/** One line per failed call in the server log: what kind, never the key. */
function logFailure(error: unknown) {
  const e = toCatalogError(error)
  const code = error instanceof Error && 'code' in error ? String(error.code) : ''
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : ''
  console.error(
    `[catalog] ${e.kind} ${code} ${error instanceof Error ? error.message : ''} ${cause}`.trim(),
  )
}

/**
 * Runs one API call and turns every outcome into a `Result`.
 *
 * `connection()` makes the page that asked for data render per request, so
 * `next build` never calls the API (and never freezes an error into a page).
 * It is awaited outside the try block on purpose: it signals Next by throwing.
 * With no key there is nothing to fetch, so that case stays static.
 */
async function request<T>(
  options: CacheOptions,
  call: (client: Client) => Promise<{ data?: { data: T }; error?: unknown; response: Response }>,
): Promise<Result<T>> {
  if (!publicEnv.publishableKey) return fail({ kind: 'not_connected', reason: 'missing_key' })
  await connection()
  try {
    const client = createPublicClient({ fetch: cachedFetch(options) })
    return ok((await unwrap(call(client))).data)
  } catch (error) {
    logFailure(error)
    return fail(toCatalogError(error))
  }
}

// `cache` shares one answer between the layout, generateMetadata and the page of a request.

export const getStoreInfo = cache((): Promise<Result<StoreInfo>> =>
  request({ tags: [tags.store] }, (c) => c.GET('/v1/store/info')),
)

export const getCategories = cache((): Promise<Result<Category[]>> =>
  request({ tags: [tags.catalog] }, (c) => c.GET('/v1/store/categories')),
)

export const getCategory = cache((slug: string): Promise<Result<CategoryDetail>> =>
  request({ tags: [tags.catalog, tags.category(slug)] }, (c) =>
    c.GET('/v1/store/categories/{slug}', { params: { path: { slug } } }),
  ),
)

export const getCollection = cache((slug: string): Promise<Result<CollectionDetail>> =>
  request({ tags: [tags.catalog, tags.collection(slug)] }, (c) =>
    c.GET('/v1/store/collections/{slug}', { params: { path: { slug } } }),
  ),
)

export type ListProductsArgs = ProductQuery

/**
 * A page of products. Searches and price ranges are never cached: anyone could
 * type endless different ones, and each would take space in the cache.
 */
export function listProducts(args: ListProductsArgs): Promise<Result<ProductList>> {
  const arbitrary = args.q || args.minPrice !== undefined || args.maxPrice !== undefined
  const options: CacheOptions = arbitrary
    ? { noStore: true }
    : {
        tags: [
          tags.catalog,
          ...(args.category ? [tags.category(args.category)] : []),
          ...(args.collection ? [tags.collection(args.collection)] : []),
        ],
      }
  return requestList(options, args)
}

async function requestList(options: CacheOptions, args: ListProductsArgs) {
  if (!publicEnv.publishableKey) return fail({ kind: 'not_connected', reason: 'missing_key' })
  await connection()
  try {
    const client = createPublicClient({ fetch: cachedFetch(options) })
    const body = await unwrap(client.GET('/v1/store/products', { params: { query: args } }))
    return ok(body)
  } catch (error) {
    logFailure(error)
    return fail(toCatalogError(error))
  }
}

export const getProduct = cache((slug: string): Promise<Result<ProductDetail>> =>
  request({ tags: [tags.catalog, tags.product(slug)] }, (c) =>
    c.GET('/v1/store/products/{slug}', { params: { path: { slug } } }),
  ),
)

export function getRelatedProducts(id: string, slug: string): Promise<Result<ProductSummary[]>> {
  return request({ tags: [tags.catalog, tags.product(slug)] }, (c) =>
    c.GET('/v1/store/products/{id}/related', { params: { path: { id }, query: { limit: 4 } } }),
  )
}

export function searchStore(q: string, limit = 6): Promise<Result<SearchResults>> {
  return request({ noStore: true }, (c) =>
    c.GET('/v1/store/search', { params: { query: { q, limit } } }),
  )
}

export const getPage = cache((slug: string): Promise<Result<StorePage>> =>
  request({ tags: [tags.pages, tags.page(slug)] }, (c) =>
    c.GET('/v1/store/pages/{slug}', { params: { path: { slug } } }),
  ),
)
