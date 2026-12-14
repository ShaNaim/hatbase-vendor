import { HaatbaseError } from '@/lib/haatbase/errors'

export type Problem = {
  title: string
  body?: string
  /** What the screen may offer: a plan upgrade note, a sign-in link, a retry. */
  kind:
    'plan_limit' | 'feature' | 'permission' | 'expired' | 'conflict' | 'rate' | 'network' | 'other'
}

const LIMIT_NAMES: Record<string, string> = {
  'api_keys.max': 'API keys',
  'webhooks.max': 'webhook endpoints',
  'products.max': 'products',
  'variants.per_product.max': 'variants per product',
  'images.per_product.max': 'images per product',
  'storage.gb': 'media storage',
  'categories.max': 'categories',
  'coupons.max': 'coupons',
  'orders.per_month.max': 'orders this month',
  'staff_accounts.max': 'staff accounts',
  'custom_pages.max': 'custom pages',
  'roles.custom.max': 'custom roles',
}

const FEATURE_NAMES: Record<string, string> = {
  'bulk_import.enabled': 'CSV import',
  'data_export.enabled': 'CSV export',
  'multi_language.enabled': 'translations',
  'coupons.enabled': 'coupons',
  'analytics.level': 'these reports',
  'roles.custom.enabled': 'custom roles',
  'email.custom_templates.enabled': 'custom email templates',
  'whatsapp.own_number.enabled': 'your own WhatsApp number',
  'remove_platform_branding.enabled': 'removing platform branding',
}

function limitKey(error: HaatbaseError): string | undefined {
  const d = error.details
  if (d && typeof d === 'object') {
    for (const field of ['key', 'limit', 'entitlement', 'limitKey']) {
      const v = (d as Record<string, unknown>)[field]
      if (typeof v === 'string') return v
    }
  }
  return /\b([a-z_]+(?:\.[a-z_]+)+)\b/.exec(error.message)?.[1]
}

/** The failed checks the API lists in `details.failures`, as one sentence. */
function livePreconditions(details: unknown): string | undefined {
  const failures = (details as { failures?: unknown } | undefined)?.failures
  if (!Array.isArray(failures) || failures.length === 0) return undefined
  const names = failures
    .map((f) =>
      typeof f === 'string'
        ? f
        : f && typeof f === 'object'
          ? String(
              (f as { label?: unknown; message?: unknown; key?: unknown }).label ??
                (f as { message?: unknown }).message ??
                (f as { key?: unknown }).key ??
                '',
            )
          : '',
    )
    .filter(Boolean)
  return names.length > 0 ? `Still to do: ${names.join('; ')}.` : undefined
}

/** Turns anything thrown by the staff client into words a shop owner can act on. */
export function describeError(error: unknown): Problem {
  if (!(error instanceof HaatbaseError))
    return { title: 'Something went wrong.', body: 'Try again.', kind: 'other' }
  switch (error.code) {
    case 'SESSION_EXPIRED':
      return {
        title: 'Your session has ended.',
        body: 'Sign in again to continue.',
        kind: 'expired',
      }
    case 'PLAN_LIMIT_REACHED': {
      const key = limitKey(error)
      const name = key ? (LIMIT_NAMES[key] ?? key) : undefined
      const d = error.details as { limit?: unknown } | undefined
      const limit = typeof d?.limit === 'number' && d.limit >= 0 ? ` (${d.limit})` : ''
      return {
        title: name
          ? `Your plan's limit for ${name}${limit} is reached.`
          : "Your plan's limit is reached.",
        body: 'Remove something you no longer need, or move to a bigger plan, then try again.',
        kind: 'plan_limit',
      }
    }
    case 'FEATURE_NOT_IN_PLAN': {
      const key = limitKey(error)
      const name = key ? (FEATURE_NAMES[key] ?? key) : 'This feature'
      return {
        title: `${name.charAt(0).toUpperCase()}${name.slice(1)} is not part of your plan.`,
        body: 'A bigger plan includes it.',
        kind: 'feature',
      }
    }
    case 'STORE_READ_ONLY':
      return {
        title: 'The store is read-only.',
        body: 'Its subscription has ended, so changes are paused.',
        kind: 'permission',
      }
    case 'INSUFFICIENT_STOCK':
      return {
        title: 'That would take stock below zero.',
        body: 'Enter a smaller amount.',
        kind: 'conflict',
      }
    case 'SCOPE_ESCALATION':
      return {
        title: 'You can only give a role or a key permissions you have yourself.',
        body: 'Untick the ones you do not hold, or ask the owner to make the change.',
        kind: 'permission',
      }
    case 'WEBHOOK_URL_FORBIDDEN':
      return {
        title: 'Haatbase cannot deliver to that address.',
        body: 'It must be a public https address. Local and private addresses (localhost, 127.0.0.1, 192.168.x.x, internal hosts) are refused, so a site on your own computer cannot receive real deliveries. Use a public URL, or test locally with pnpm webhook:send.',
        kind: 'conflict',
      }
    case 'WEBHOOK_ENDPOINT_DISABLED':
      return {
        title: 'This endpoint is switched off.',
        body: 'Enable it first, then try again.',
        kind: 'conflict',
      }
    case 'KEY_REVOKED':
      return {
        title: 'That key has been revoked.',
        body: 'A revoked key cannot be changed.',
        kind: 'conflict',
      }
    case 'KEY_NOT_ACTIVE':
      return {
        title: 'That key is not active.',
        body: 'Only an active key can be rotated.',
        kind: 'conflict',
      }
    case 'STAFF_SESSION_REQUIRED':
      return {
        title: 'Only a signed-in staff member can do that.',
        kind: 'permission',
      }
    case 'LIVE_MODE_NOT_ENABLED':
      return {
        title: 'Live mode is not approved for this store yet.',
        body: 'Request live mode from the dashboard first.',
        kind: 'conflict',
      }
    case 'LIVE_MODE_PRECONDITION_FAILED':
      return {
        title: 'The store is not ready for live mode yet.',
        body: livePreconditions(error.details),
        kind: 'conflict',
      }
    case 'SAME_PLAN':
      return { title: 'That is already your plan.', kind: 'conflict' }
    case 'SUBSCRIPTION_EXISTS':
      return {
        title: 'The store already has a subscription.',
        body: 'Change the plan instead.',
        kind: 'conflict',
      }
    case 'PDF_UNAVAILABLE':
      return {
        title: 'The PDF could not be made right now.',
        body: 'Try again in a moment.',
        kind: 'network',
      }
    case 'NETWORK_ERROR':
      return {
        title: 'Could not reach the platform.',
        body: 'Check your connection and try again.',
        kind: 'network',
      }
  }
  if (error.status === 403)
    return {
      title: 'You do not have permission to do that.',
      body: 'Ask the store owner to change your role.',
      kind: 'permission',
    }
  if (error.status === 429)
    return {
      title: 'Too many requests.',
      body: error.retryAfter
        ? `Wait about ${error.retryAfter} seconds and try again.`
        : 'Wait a moment and try again.',
      kind: 'rate',
    }
  if (error.status === 409 || error.status === 422 || error.status === 400)
    return { title: error.message, kind: 'conflict' }
  if (error.status === 404) return { title: 'That no longer exists.', kind: 'other' }
  if (error.status >= 500 || error.status === 0)
    return { title: 'The platform had a problem.', body: 'Try again in a moment.', kind: 'network' }
  return { title: error.message || 'Something went wrong.', kind: 'other' }
}

/** One line, for a toast. */
export const errorLine = (error: unknown): string => {
  const p = describeError(error)
  return p.body ? `${p.title} ${p.body}` : p.title
}
