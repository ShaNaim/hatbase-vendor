import type { ProductQuery } from './types'

export const SORTS = [
  'newest',
  'price_asc',
  'price_desc',
  'title',
  'position',
  'relevance',
] as const
export type Sort = (typeof SORTS)[number]

export type RawParams = Record<string, string | string[] | undefined>

export type ListFilters = {
  /** Category slug (shop and search pages only). */
  category: string | undefined
  /** Whole taka. */
  minTaka: number | undefined
  maxTaka: number | undefined
  inStock: boolean
  /** Undefined means the page's default sort. */
  sort: Sort | undefined
  cursor: string | undefined
  q: string | undefined
}

export type ParseOptions = {
  /** Sorts this page offers. Others are ignored. */
  sorts: readonly Sort[]
  /** A sort equal to this is the same as no sort in the URL. */
  defaultSort?: Sort
  /** When given, `category` is kept only if it is one of these slugs. */
  categorySlugs?: ReadonlySet<string>
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
const TAKA = /^\d{1,7}$/
const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/
const CURSOR = /^[A-Za-z0-9_\-=.~]{1,600}$/
export const MAX_QUERY_LENGTH = 100

/** Reads the URL's query. Anything invalid is dropped, never thrown on. */
export function parseFilters(params: RawParams, options: ParseOptions): ListFilters {
  const minRaw = first(params.min)?.trim()
  const maxRaw = first(params.max)?.trim()
  const min = minRaw && TAKA.test(minRaw) ? Number(minRaw) : undefined
  let max = maxRaw && TAKA.test(maxRaw) ? Number(maxRaw) : undefined
  if (min !== undefined && max !== undefined && max < min) max = undefined

  const category = first(params.category)?.trim()
  const sort = first(params.sort)
  const cursor = first(params.cursor)
  const q = first(params.q)?.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH)

  return {
    category:
      category && SLUG.test(category) && (options.categorySlugs?.has(category) ?? true)
        ? category
        : undefined,
    minTaka: min,
    maxTaka: max,
    inStock: first(params.stock) === '1',
    sort:
      sort && sort !== options.defaultSort && (options.sorts as readonly string[]).includes(sort)
        ? (sort as Sort)
        : undefined,
    cursor: cursor && CURSOR.test(cursor) ? cursor : undefined,
    q: q ? q : undefined,
  }
}

/** The query string (no leading "?") for a filter set; defaults are left out. */
export function serialiseFilters(
  filters: Partial<ListFilters>,
  defaultSort: Sort | undefined = undefined,
): string {
  const out = new URLSearchParams()
  if (filters.q) out.set('q', filters.q)
  if (filters.category) out.set('category', filters.category)
  if (filters.minTaka !== undefined) out.set('min', String(filters.minTaka))
  if (filters.maxTaka !== undefined) out.set('max', String(filters.maxTaka))
  if (filters.inStock) out.set('stock', '1')
  if (filters.sort && filters.sort !== defaultSort) out.set('sort', filters.sort)
  if (filters.cursor) out.set('cursor', filters.cursor)
  return out.toString()
}

export function hrefWith(path: string, query: string): string {
  return query ? `${path}?${query}` : path
}

/** True when anything beyond the bare page is in the URL. */
export function isFiltered(filters: ListFilters): boolean {
  return Boolean(
    filters.category ||
    filters.minTaka !== undefined ||
    filters.maxTaka !== undefined ||
    filters.inStock ||
    filters.sort ||
    filters.cursor ||
    filters.q,
  )
}

/** Taka to paisa, the only arithmetic the storefront does on money. */
const toPaisa = (taka: number) => taka * 100

/** The API's query for a filter set. */
export function toApiQuery(
  filters: ListFilters,
  base: { defaultSort: Sort; collection?: string; category?: string; limit?: number },
): ProductQuery {
  return {
    ...(base.collection ? { collection: base.collection } : {}),
    ...(base.category || filters.category ? { category: base.category ?? filters.category } : {}),
    ...(filters.q ? { q: filters.q } : {}),
    ...(filters.minTaka !== undefined ? { minPrice: toPaisa(filters.minTaka) } : {}),
    ...(filters.maxTaka !== undefined ? { maxPrice: toPaisa(filters.maxTaka) } : {}),
    ...(filters.inStock ? { inStock: 'true' as const } : {}),
    sort: filters.sort ?? base.defaultSort,
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
    limit: base.limit ?? 24,
  }
}
