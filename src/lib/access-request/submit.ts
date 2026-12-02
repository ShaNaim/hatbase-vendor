import { createAnonymousClient } from '@/lib/haatbase/public'
import { HaatbaseError, unwrap } from '@/lib/haatbase/errors'
import { ACCESS_REQUEST_FIELDS, type AccessRequestField, type AccessRequestPayload } from './schema'

export type SubmitResult =
  /** Always the answer, even for an address that applied before (the API hides that on purpose). */
  | { status: 'received' }
  /** `400`: per-field messages from the API (English), plus anything not tied to a field. */
  | { status: 'invalid'; fields: Partial<Record<AccessRequestField, string>>; general?: string }
  /** `429`: wait this many seconds when the API said so. */
  | { status: 'rate_limited'; retryAfter?: number }
  /** No answer at all: offline, DNS, CORS. */
  | { status: 'network' }
  | { status: 'error'; message: string; requestId?: string }

type ValidationDetail = { path?: unknown; message?: unknown }

/** Reads the API's `400` details (`[{ path, message }]`) into field messages. */
export function mapValidationDetails(details: unknown): {
  fields: Partial<Record<AccessRequestField, string>>
  general?: string
} {
  const fields: Partial<Record<AccessRequestField, string>> = {}
  const general: string[] = []
  if (Array.isArray(details)) {
    for (const item of details as ValidationDetail[]) {
      const message = typeof item?.message === 'string' ? item.message : undefined
      if (!message) continue
      const path = typeof item.path === 'string' ? item.path.split('.')[0] : undefined
      if (path && (ACCESS_REQUEST_FIELDS as readonly string[]).includes(path)) {
        const field = path as AccessRequestField
        fields[field] ??= message
      } else general.push(path ? `${path}: ${message}` : message)
    }
  }
  return { fields, general: general.length ? general.join(' ') : undefined }
}

export function resultFromError(error: unknown): SubmitResult {
  if (!(error instanceof HaatbaseError)) throw error
  if (error.code === HaatbaseError.NETWORK) return { status: 'network' }
  if (error.status === 429) return { status: 'rate_limited', retryAfter: error.retryAfter }
  if (error.status === 400) {
    const { fields, general } = mapValidationDetails(error.details)
    return {
      status: 'invalid',
      fields,
      general: Object.keys(fields).length === 0 ? (general ?? error.message) : general,
    }
  }
  return { status: 'error', message: error.message, requestId: error.requestId }
}

/**
 * Sends the request straight from wherever this runs (the browser, for the
 * form) to the API. The API limits by caller IP (5 an hour), so it must not be
 * proxied through this site's server, where every applicant would share one IP.
 */
export async function submitAccessRequest(
  payload: AccessRequestPayload,
  client = createAnonymousClient(),
): Promise<SubmitResult> {
  try {
    await unwrap(client.POST('/v1/public/access-requests', { body: payload }))
    return { status: 'received' }
  } catch (error) {
    return resultFromError(error)
  }
}
