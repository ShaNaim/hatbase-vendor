import { HaatbaseError, MissingKeyError } from '@/lib/haatbase/errors'

/**
 * The few things a storefront page can do about a failed API call. Pages switch
 * on `kind`; they never look at HTTP statuses.
 */
export type CatalogError =
  | { kind: 'not_found' }
  /** No key, a wrong key, a secret key, or a key limited to other origins. */
  | { kind: 'not_connected'; reason: 'missing_key' | 'invalid_key' }
  | { kind: 'suspended' }
  | { kind: 'maintenance' }
  | { kind: 'bad_request' }
  | { kind: 'rate_limited'; retryAfter: number | undefined }
  /** Network failure, timeout, 5xx or a body that is not the documented shape. */
  | { kind: 'unavailable'; requestId: string | undefined }

export type Result<T> = { ok: true; data: T } | { ok: false; error: CatalogError }

export const ok = <T>(data: T): Result<T> => ({ ok: true, data })
export const fail = (error: CatalogError): Result<never> => ({ ok: false, error })

const INVALID_KEY_CODES = new Set([
  'MISSING_API_KEY',
  'INVALID_API_KEY',
  'SECRET_KEY_NOT_ALLOWED',
  'ORIGIN_NOT_ALLOWED',
  'API_KEY_EXPIRED',
  'API_KEY_REVOKED',
])

/** Maps whatever a call threw to a `CatalogError`. */
export function toCatalogError(error: unknown): CatalogError {
  if (error instanceof MissingKeyError) return { kind: 'not_connected', reason: 'missing_key' }
  if (!(error instanceof HaatbaseError)) return { kind: 'unavailable', requestId: undefined }
  const { status, code } = error
  if (code === 'TENANT_SUSPENDED') return { kind: 'suspended' }
  if (/MAINTENANCE/.test(code)) return { kind: 'maintenance' }
  if (INVALID_KEY_CODES.has(code) || status === 401) {
    return { kind: 'not_connected', reason: 'invalid_key' }
  }
  if (status === 404) return { kind: 'not_found' }
  if (status === 400 || status === 422) return { kind: 'bad_request' }
  if (status === 429) return { kind: 'rate_limited', retryAfter: error.retryAfter }
  return { kind: 'unavailable', requestId: error.requestId }
}
