/**
 * The only `/v1/store/*` calls the `/api/store/*` proxy forwards for a signed-in shopper.
 * The browser names a path and a method; this table decides whether it is one of them
 * and builds the upstream path itself, so a segment can never add a slash, a dot-dot
 * or another route. Nothing here is a general proxy.
 */
import { hasPathTrick, IDEMPOTENCY_KEY, SEGMENT, UUID } from './route-guards'

export { hasPathTrick, IDEMPOTENCY_KEY }

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'
type Query = 'limit' | 'cursor' | 'district'

type Rule = {
  method: Method
  /** Literal segments, or `:id` for a UUID. */
  parts: readonly string[]
  /** The JSON body is forwarded (otherwise any body is dropped). */
  body?: boolean
  /** The answer is passed on as a stream (the invoice PDF). */
  stream?: boolean
  /** Query parameters that are passed on; every other one is dropped. */
  query?: readonly Query[]
  /** The `Idempotency-Key` header is passed on. */
  idempotent?: boolean
}

export const STORE_RULES: readonly Rule[] = [
  { method: 'GET', parts: ['me'] },
  { method: 'PATCH', parts: ['me'], body: true },
  { method: 'GET', parts: ['me', 'addresses'] },
  { method: 'POST', parts: ['me', 'addresses'], body: true },
  { method: 'PATCH', parts: ['me', 'addresses', ':id'], body: true },
  { method: 'DELETE', parts: ['me', 'addresses', ':id'] },
  { method: 'GET', parts: ['me', 'wishlist'], query: ['limit', 'cursor'] },
  { method: 'POST', parts: ['me', 'wishlist'], body: true },
  { method: 'DELETE', parts: ['me', 'wishlist', ':id'] },
  { method: 'GET', parts: ['me', 'orders'], query: ['limit', 'cursor'] },
  { method: 'GET', parts: ['me', 'orders', ':id'] },
  { method: 'POST', parts: ['cart'] },
  { method: 'GET', parts: ['cart'] },
  { method: 'POST', parts: ['cart', 'items'], body: true },
  { method: 'PATCH', parts: ['cart', 'items', ':id'], body: true },
  { method: 'DELETE', parts: ['cart', 'items', ':id'] },
  { method: 'POST', parts: ['cart', 'coupon'], body: true },
  { method: 'DELETE', parts: ['cart', 'coupon'] },
  { method: 'POST', parts: ['cart', 'recover'], body: true },
  { method: 'GET', parts: ['cart', 'shipping-rates'], query: ['district'] },
  { method: 'POST', parts: ['checkout'], body: true, idempotent: true },
  { method: 'GET', parts: ['orders', ':id'] },
  { method: 'POST', parts: ['orders', ':id', 'confirm'], body: true },
  { method: 'POST', parts: ['orders', ':id', 'confirm', 'resend'] },
  { method: 'POST', parts: ['orders', ':id', 'payments'], body: true },
  { method: 'GET', parts: ['orders', ':id', 'invoice.pdf'], stream: true },
]

export type StoreRoute = {
  method: Method
  /** Path and query under the API, such as `/v1/store/me/addresses/<id>`. */
  upstream: string
  body: boolean
  stream: boolean
  idempotent: boolean
}

const QUERY_VALUE: Record<Query, RegExp> = {
  limit: /^\d{1,3}$/,
  cursor: /^[A-Za-z0-9_\-=.~+]{1,600}$/,
  // eslint-disable-next-line no-control-regex
  district: /^[^\u0000-\u001f\u007f]{1,80}$/u,
}

/**
 * `segments` are the decoded path segments after `/api/store`. Returns null for anything that
 * is not exactly one allowed method + path pair.
 */
export function matchStoreRoute(
  method: string,
  segments: readonly string[],
  search: URLSearchParams = new URLSearchParams(),
): StoreRoute | null {
  const m = method.toUpperCase()
  if (m !== 'GET' && m !== 'POST' && m !== 'PATCH' && m !== 'DELETE') return null
  if (segments.length === 0 || segments.length > 4) return null
  for (const s of segments) {
    if (!SEGMENT.test(s) || s === '.' || s === '..') return null
  }
  const rule = STORE_RULES.find(
    (r) =>
      r.method === m &&
      r.parts.length === segments.length &&
      r.parts.every((p, i) => (p === ':id' ? UUID.test(segments[i] as string) : p === segments[i])),
  )
  if (!rule) return null
  const qs = new URLSearchParams()
  for (const key of rule.query ?? []) {
    const value = search.get(key)
    if (value !== null && QUERY_VALUE[key].test(value)) qs.set(key, value)
  }
  const query = qs.toString()
  return {
    method: rule.method,
    upstream: `/v1/store/${segments.join('/')}${query ? `?${query}` : ''}`,
    body: rule.body === true,
    stream: rule.stream === true,
    idempotent: rule.idempotent === true,
  }
}
