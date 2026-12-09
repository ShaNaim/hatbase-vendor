/**
 * The only `/v1/admin/*` calls the staff handler (`/admin/api/*`) forwards. The browser names
 * a method and a path; this table decides whether that is exactly one allowed pair, and builds
 * the upstream path itself, so a segment can never add a slash, a dot-dot or another route.
 * Query parameters pass only when the rule lists them and the value fits their pattern.
 * Nothing here is a general proxy. The API still checks the staff member's permissions.
 */
import { SEGMENT, UUID } from './route-guards'

export type StaffMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

const control = '\\u0000-\\u001f\\u007f'
const choice = (...values: string[]) => new RegExp(`^(?:${values.join('|')})$`)

/** Value patterns for query keys. A key means the same on every route that lists it. */
export const QUERY_PATTERNS = {
  limit: /^\d{1,3}$/,
  cursor: /^[A-Za-z0-9_\-=.~+]{1,600}$/,
  q: new RegExp(`^[^${control}]{1,100}$`, 'u'),
  tags: new RegExp(`^[^${control}]{1,200}$`, 'u'),
  uuid: UUID,
  parentId: new RegExp(`^(?:root|${UUID.source.slice(1, -1)})$`, 'i'),
  bool: choice('true', 'false'),
  sort: /^-?[A-Za-z]{1,20}$/,
  date: /^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.+Z-]{1,30})?$/,
  range: choice('7d', '30d', '90d', '365d', 'custom'),
  interval: choice('day', 'week', 'month'),
  productStatus: choice('draft', 'active', 'archived'),
  orderStatus: choice(
    'pending',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'returned',
    'refunded',
    'cancelled',
    'expired',
  ),
  paymentStatus: choice('unpaid', 'pending', 'paid', 'partially_refunded', 'refunded', 'failed'),
  confirmationStatus: choice('not_required', 'awaiting', 'confirmed', 'failed'),
  paymentMethod: choice('cod', 'online'),
  source: choice('storefront', 'admin', 'api'),
  activeOrDisabled: choice('active', 'disabled'),
  purpose: choice('product', 'store_asset', 'import', 'export', 'invoice'),
  mediaStatus: choice('pending_upload', 'processing', 'ready', 'failed'),
  jobKind: choice('import', 'export'),
  jobStatus: choice('pending', 'running', 'completed', 'completed_with_errors', 'failed'),
} as const satisfies Record<string, RegExp>

type QueryKind = keyof typeof QUERY_PATTERNS
type Query = Readonly<Record<string, QueryKind>>

export type StaffRule = {
  method: StaffMethod
  /** Literal segments after `/v1/admin`, or `:id` for a UUID. */
  parts: readonly string[]
  /** Query keys that pass, each with the pattern its value must match. */
  query?: Query
  /** The JSON body is forwarded (otherwise any body is dropped). */
  body?: boolean
  /** The answer is passed on as a stream (CSV, PDF). */
  stream?: boolean
  /** The `Idempotency-Key` header is passed on. */
  idempotent?: boolean
}

const page = { limit: 'limit', cursor: 'cursor' } as const
const range = { range: 'range', from: 'date', to: 'date' } as const

export const STAFF_RULES: readonly StaffRule[] = [
  // Session, plan and announcements
  { method: 'GET', parts: ['auth', 'me'] },
  { method: 'GET', parts: ['entitlements'] },
  { method: 'GET', parts: ['usage'] },
  { method: 'GET', parts: ['announcements'] },
  { method: 'GET', parts: ['api-keys'], query: page },

  // Analytics (plan gated by the API)
  { method: 'GET', parts: ['analytics', 'summary'], query: range },
  { method: 'GET', parts: ['analytics', 'sales'], query: { ...range, interval: 'interval' } },
  { method: 'GET', parts: ['analytics', 'top-products'], query: { ...range, limit: 'limit' } },

  // Products
  {
    method: 'GET',
    parts: ['products'],
    query: {
      ...page,
      status: 'productStatus',
      categoryId: 'uuid',
      collectionId: 'uuid',
      q: 'q',
      lowStock: 'bool',
      sort: 'sort',
    },
  },
  { method: 'POST', parts: ['products'], body: true },
  { method: 'GET', parts: ['products', ':id'] },
  { method: 'PATCH', parts: ['products', ':id'], body: true },
  { method: 'DELETE', parts: ['products', ':id'] },
  { method: 'PUT', parts: ['products', ':id', 'options'], body: true },
  { method: 'POST', parts: ['products', ':id', 'variants'], body: true },
  { method: 'PATCH', parts: ['products', ':id', 'variants', ':id'], body: true },
  { method: 'DELETE', parts: ['products', ':id', 'variants', ':id'] },
  { method: 'PUT', parts: ['products', ':id', 'media'], body: true },
  { method: 'POST', parts: ['products', 'import'], body: true },
  { method: 'POST', parts: ['products', 'export'], body: true },
  { method: 'POST', parts: ['inventory', 'adjust'], body: true },

  // Media (the bytes go straight to the presigned URL, not through here)
  {
    method: 'GET',
    parts: ['media'],
    query: { ...page, purpose: 'purpose', status: 'mediaStatus' },
  },
  { method: 'POST', parts: ['media', 'uploads'], body: true },
  { method: 'GET', parts: ['media', ':id'] },
  { method: 'POST', parts: ['media', ':id', 'complete'] },
  { method: 'DELETE', parts: ['media', ':id'] },

  // Categories and collections
  {
    method: 'GET',
    parts: ['categories'],
    query: { ...page, parentId: 'parentId', q: 'q', tree: 'bool' },
  },
  { method: 'POST', parts: ['categories'], body: true },
  { method: 'PATCH', parts: ['categories', ':id'], body: true },
  { method: 'DELETE', parts: ['categories', ':id'] },
  { method: 'GET', parts: ['collections'], query: { ...page, q: 'q' } },
  { method: 'POST', parts: ['collections'], body: true },
  { method: 'GET', parts: ['collections', ':id'] },
  { method: 'PATCH', parts: ['collections', ':id'], body: true },
  { method: 'DELETE', parts: ['collections', ':id'] },
  { method: 'PUT', parts: ['collections', ':id', 'products'], body: true },

  // CSV jobs
  { method: 'GET', parts: ['data-jobs'], query: { ...page, kind: 'jobKind', status: 'jobStatus' } },
  { method: 'GET', parts: ['data-jobs', ':id'] },

  // Orders (part B)
  {
    method: 'GET',
    parts: ['orders'],
    query: {
      ...page,
      status: 'orderStatus',
      paymentStatus: 'paymentStatus',
      confirmationStatus: 'confirmationStatus',
      paymentMethod: 'paymentMethod',
      source: 'source',
      customerId: 'uuid',
      createdFrom: 'date',
      createdTo: 'date',
      q: 'q',
      sort: 'sort',
    },
  },
  { method: 'POST', parts: ['orders'], body: true, idempotent: true },
  { method: 'GET', parts: ['orders', ':id'] },
  { method: 'GET', parts: ['orders', ':id', 'events'] },
  { method: 'POST', parts: ['orders', ':id', 'transition'], body: true },
  // The API wants a JSON object here, even an empty one: with no body it answers 400.
  { method: 'POST', parts: ['orders', ':id', 'confirm'], body: true },
  { method: 'POST', parts: ['orders', ':id', 'notes'], body: true },
  { method: 'POST', parts: ['orders', ':id', 'shipments'], body: true },
  { method: 'PATCH', parts: ['orders', ':id', 'shipments', ':id'], body: true },
  { method: 'POST', parts: ['orders', ':id', 'payments', ':id', 'mark-paid'], body: true },
  { method: 'GET', parts: ['orders', ':id', 'refunds'] },
  { method: 'POST', parts: ['orders', ':id', 'refunds'], body: true, idempotent: true },
  { method: 'POST', parts: ['orders', ':id', 'refunds', ':id', 'retry'] },
  { method: 'GET', parts: ['orders', ':id', 'invoice.pdf'], stream: true },

  // Shipping rates, read only: the manual order picks one (`shipping:read`)
  { method: 'GET', parts: ['shipping-zones'] },

  // Customers (part B)
  {
    method: 'GET',
    parts: ['customers'],
    query: {
      ...page,
      q: 'q',
      status: 'activeOrDisabled',
      tags: 'tags',
      acceptsMarketing: 'bool',
      sort: 'sort',
    },
  },
  { method: 'GET', parts: ['customers', ':id'] },
  { method: 'PATCH', parts: ['customers', ':id'], body: true },
  { method: 'GET', parts: ['customers', ':id', 'orders'], query: page },

  // Coupons (part B)
  {
    method: 'GET',
    parts: ['coupons'],
    query: { ...page, q: 'q', status: 'activeOrDisabled', sort: 'sort' },
  },
  { method: 'POST', parts: ['coupons'], body: true },
  { method: 'GET', parts: ['coupons', ':id'] },
  { method: 'PATCH', parts: ['coupons', ':id'], body: true },
  { method: 'DELETE', parts: ['coupons', ':id'] },
]

export type StaffRoute = {
  method: StaffMethod
  /** Path and query under the API, such as `/v1/admin/products/<id>`. */
  upstream: string
  body: boolean
  stream: boolean
  idempotent: boolean
}

export type StaffMatch =
  | { kind: 'route'; route: StaffRoute }
  | { kind: 'not_found' }
  /** An allowed route, but one of its query values does not fit. */
  | { kind: 'bad_query'; key: string }

const METHODS = new Set<string>(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
const MAX_SEGMENTS = 5

/**
 * `segments` are the decoded path segments after `/admin/api`. Anything that is not exactly one
 * allowed method + path pair is `not_found`. Unknown query keys are dropped; a known key with a
 * value of the wrong shape is refused, so a typo never silently shows unfiltered data.
 */
export function matchStaffRoute(
  method: string,
  segments: readonly string[],
  search: URLSearchParams = new URLSearchParams(),
): StaffMatch {
  const m = method.toUpperCase()
  if (!METHODS.has(m)) return { kind: 'not_found' }
  if (segments.length === 0 || segments.length > MAX_SEGMENTS) return { kind: 'not_found' }
  for (const s of segments) {
    if (!SEGMENT.test(s) || s === '.' || s === '..') return { kind: 'not_found' }
  }
  const rule = STAFF_RULES.find(
    (r) =>
      r.method === m &&
      r.parts.length === segments.length &&
      r.parts.every((p, i) => (p === ':id' ? UUID.test(segments[i] as string) : p === segments[i])),
  )
  if (!rule) return { kind: 'not_found' }
  const qs = new URLSearchParams()
  for (const [key, kind] of Object.entries(rule.query ?? {})) {
    const value = search.get(key)
    if (value === null) continue
    if (!QUERY_PATTERNS[kind].test(value)) return { kind: 'bad_query', key }
    qs.set(key, value)
  }
  const query = qs.toString()
  return {
    kind: 'route',
    route: {
      method: rule.method,
      upstream: `/v1/admin/${segments.join('/')}${query ? `?${query}` : ''}`,
      body: rule.body === true,
      stream: rule.stream === true,
      idempotent: rule.idempotent === true,
    },
  }
}
