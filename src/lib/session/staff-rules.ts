/**
 * The only `/v1/admin/*` calls the staff handler (`/admin/api/*`) forwards. The browser names
 * a method and a path; this table decides whether that is exactly one allowed pair, and builds
 * the upstream path itself, so a segment can never add a slash, a dot-dot or another route.
 * Query parameters pass only when the rule lists them and the value fits their pattern.
 * Nothing here is a general proxy. The API still checks the staff member's permissions.
 */
import { SEGMENT, UUID } from './route-guards'
import { REVALIDATION } from './revalidation'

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
  pageStatus: choice('draft', 'published'),
  messageChannel: choice('email', 'whatsapp'),
  messageDirection: choice('inbound', 'outbound'),
  messageStatus: choice('queued', 'sent', 'delivered', 'read', 'failed', 'suppressed'),
  deliveryStatus: choice('pending', 'succeeded', 'failed', 'dead'),
  actorType: choice('platform_admin', 'staff', 'api_key', 'customer', 'system'),
  mode: choice('test', 'live'),
  /** An event key, an action prefix or a target type: letters, digits and . _ : - only. */
  dotted: /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/,
} as const satisfies Record<string, RegExp>

type QueryKind = keyof typeof QUERY_PATTERNS
type Query = Readonly<Record<string, QueryKind>>

/**
 * What a `:name` segment may be. `:id` is a UUID; `:event` is a notification event key such as
 * `order.confirmed` or `staff.order_placed`; `:locale` is a language the email templates have.
 */
export const PARAMS: Readonly<Record<string, RegExp>> = {
  ':id': UUID,
  ':event': /^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)*$/,
  ':locale': choice('en', 'bn'),
}

export type StaffRule = {
  method: StaffMethod
  /** Literal segments after `/v1/admin`, or a `PARAMS` name such as `:id` (a UUID). */
  parts: readonly string[]
  /** Query keys that pass, each with the pattern its value must match. */
  query?: Query
  /** The JSON body is forwarded (otherwise any body is dropped). */
  body?: boolean
  /** The answer is passed on as a stream (CSV, PDF). */
  stream?: boolean
  /** The `Idempotency-Key` header is passed on. */
  idempotent?: boolean
  /**
   * Storefront cache areas (keys of `REVALIDATION`) to refresh after a 2xx answer. For writes the
   * API sends no webhook for: the store profile, pages, policies and branding.
   */
  revalidates?: readonly (keyof typeof REVALIDATION)[]
}

const page = { limit: 'limit', cursor: 'cursor' } as const
const range = { range: 'range', from: 'date', to: 'date' } as const

const CORE_RULES: readonly StaffRule[] = [
  // Session, plan and announcements
  { method: 'GET', parts: ['auth', 'me'] },
  { method: 'GET', parts: ['entitlements'] },
  { method: 'GET', parts: ['usage'] },
  { method: 'GET', parts: ['announcements'] },
  { method: 'GET', parts: ['api-keys'], query: page },
  { method: 'GET', parts: ['onboarding'] },
  { method: 'GET', parts: ['live-mode'] },
  // The request is built and tested, but a test run never sends it (it asks the platform team).
  { method: 'POST', parts: ['live-mode', 'request'], body: true },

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
  // Alt text and removal show on the storefront when the picture is a logo or banner.
  { method: 'PATCH', parts: ['media', ':id'], body: true, revalidates: ['store'] },
  { method: 'DELETE', parts: ['media', ':id'], revalidates: ['store'] },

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

  // Shipping zones and rates (the manual order also reads them with `shipping:read`)
  { method: 'GET', parts: ['shipping-zones'] },
  { method: 'POST', parts: ['shipping-zones'], body: true },
  { method: 'PATCH', parts: ['shipping-zones', ':id'], body: true },
  { method: 'DELETE', parts: ['shipping-zones', ':id'] },
  { method: 'POST', parts: ['shipping-zones', ':id', 'rates'], body: true },
  { method: 'PATCH', parts: ['shipping-rates', ':id'], body: true },
  { method: 'DELETE', parts: ['shipping-rates', ':id'] },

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

  // Settings (Phase 7, part A). The store profile, policies, pages and branding send no webhook,
  // so a write refreshes the storefront's cached copy itself (`revalidates`).
  { method: 'GET', parts: ['store'] },
  { method: 'PATCH', parts: ['store'], body: true, revalidates: ['store'] },
  { method: 'GET', parts: ['pages'], query: { ...page, status: 'pageStatus' } },
  { method: 'POST', parts: ['pages'], body: true, revalidates: ['store', 'pages'] },
  { method: 'GET', parts: ['pages', ':id'] },
  { method: 'PATCH', parts: ['pages', ':id'], body: true, revalidates: ['store', 'pages'] },
  { method: 'DELETE', parts: ['pages', ':id'], revalidates: ['store', 'pages'] },

  // Payments: one gateway, SSLCommerz. The store info lists the online methods it gives.
  { method: 'GET', parts: ['payments', 'gateways'] },
  {
    method: 'PUT',
    parts: ['payments', 'gateways', 'sslcommerz'],
    body: true,
    revalidates: ['store'],
  },
  { method: 'DELETE', parts: ['payments', 'gateways', 'sslcommerz'], revalidates: ['store'] },

  // Notifications, email and WhatsApp (read only: no credentials pass through this app)
  { method: 'GET', parts: ['notifications', 'settings'] },
  { method: 'PUT', parts: ['notifications', 'settings'], body: true },
  { method: 'GET', parts: ['notifications', 'test-recipients'] },
  { method: 'POST', parts: ['notifications', 'test-recipients'], body: true },
  { method: 'POST', parts: ['notifications', 'test-recipients', ':id', 'verify'], body: true },
  { method: 'DELETE', parts: ['notifications', 'test-recipients', ':id'] },
  { method: 'GET', parts: ['email', 'settings'] },
  { method: 'PUT', parts: ['email', 'settings'], body: true },
  { method: 'GET', parts: ['email', 'templates'] },
  { method: 'POST', parts: ['email', 'templates', 'preview'], body: true },
  { method: 'PUT', parts: ['email', 'templates', ':event', ':locale'], body: true },
  { method: 'DELETE', parts: ['email', 'templates', ':event', ':locale'] },
  { method: 'GET', parts: ['whatsapp', 'account'] },
  { method: 'GET', parts: ['whatsapp', 'templates'] },
  { method: 'POST', parts: ['whatsapp', 'templates', 'sync'] },

  // Staff and roles
  { method: 'GET', parts: ['staff'] },
  { method: 'POST', parts: ['staff', 'invites'], body: true },
  { method: 'PATCH', parts: ['staff', ':id'], body: true },
  { method: 'DELETE', parts: ['staff', ':id'] },
  { method: 'POST', parts: ['staff', ':id', 'resend-invite'] },
  { method: 'GET', parts: ['roles'] },
  { method: 'POST', parts: ['roles'], body: true },
  { method: 'PATCH', parts: ['roles', ':id'], body: true },
  { method: 'DELETE', parts: ['roles', ':id'] },
]

// Phase 7, part B: billing, developers (keys, webhooks), messages and the audit log. The key
// reveal is NOT here: it has its own route (`api-keys/[id]/reveal`) with its own checks.
const BILLING_RULES: readonly StaffRule[] = [
  { method: 'GET', parts: ['billing', 'subscription'] },
  { method: 'POST', parts: ['billing', 'subscription'], body: true },
  { method: 'GET', parts: ['billing', 'plans'] },
  { method: 'POST', parts: ['billing', 'subscription', 'change'], body: true },
  { method: 'POST', parts: ['billing', 'subscription', 'cancel'], body: true },
  { method: 'POST', parts: ['billing', 'subscription', 'resume'] },
  { method: 'GET', parts: ['billing', 'addons'] },
  { method: 'POST', parts: ['billing', 'addons'], body: true },
  { method: 'DELETE', parts: ['billing', 'addons', ':id'] },
  { method: 'GET', parts: ['billing', 'invoices'], query: page },
  { method: 'GET', parts: ['billing', 'invoices', ':id'] },
  { method: 'GET', parts: ['billing', 'invoices', ':id', 'pdf'], stream: true },
]

const DEVELOPER_RULES: readonly StaffRule[] = [
  { method: 'POST', parts: ['api-keys'], body: true },
  { method: 'PATCH', parts: ['api-keys', ':id'], body: true },
  { method: 'POST', parts: ['api-keys', ':id', 'rotate'], body: true },
  { method: 'POST', parts: ['api-keys', ':id', 'revoke'] },
  { method: 'GET', parts: ['webhook-events'], query: page },
  { method: 'GET', parts: ['webhooks'], query: page },
  { method: 'POST', parts: ['webhooks'], body: true },
  { method: 'GET', parts: ['webhooks', ':id'] },
  { method: 'PATCH', parts: ['webhooks', ':id'], body: true },
  { method: 'DELETE', parts: ['webhooks', ':id'] },
  { method: 'POST', parts: ['webhooks', ':id', 'rotate-secret'] },
  { method: 'POST', parts: ['webhooks', ':id', 'test'] },
  {
    method: 'GET',
    parts: ['webhooks', ':id', 'deliveries'],
    query: { ...page, status: 'deliveryStatus', event: 'dotted' },
  },
  { method: 'GET', parts: ['webhook-deliveries', ':id'] },
  { method: 'POST', parts: ['webhook-deliveries', ':id', 'replay'], idempotent: true },
  {
    method: 'GET',
    parts: ['messages'],
    query: {
      ...page,
      channel: 'messageChannel',
      direction: 'messageDirection',
      status: 'messageStatus',
      eventKey: 'dotted',
      q: 'q',
      from: 'date',
      to: 'date',
    },
  },
  { method: 'GET', parts: ['messages', ':id'] },
  {
    method: 'GET',
    parts: ['audit-logs'],
    query: {
      ...page,
      actorType: 'actorType',
      actorId: 'uuid',
      action: 'dotted',
      targetType: 'dotted',
      targetId: 'dotted',
      env: 'mode',
      from: 'date',
      to: 'date',
    },
  },
]

export const STAFF_RULES: readonly StaffRule[] = [
  ...CORE_RULES,
  ...BILLING_RULES,
  ...DEVELOPER_RULES,
]

export type StaffRoute = {
  method: StaffMethod
  /** Path and query under the API, such as `/v1/admin/products/<id>`. */
  upstream: string
  body: boolean
  stream: boolean
  idempotent: boolean
  /** Storefront cache tags to expire once the API has answered 2xx. */
  revalidates: readonly string[]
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
      r.parts.every((p, i) => {
        const shape = PARAMS[p]
        return shape ? shape.test(segments[i] as string) : p === segments[i]
      }),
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
      revalidates: (rule.revalidates ?? []).flatMap((area) => REVALIDATION[area]),
    },
  }
}
