import 'server-only'
import { publicEnv } from '@/lib/env/public'
import { UUID } from './route-guards'
import type { StaffEnv } from './constants'
import { matchStaffRoute, type StaffRoute } from './staff-rules'

export type StaffForwardResult = {
  status: number
  /** The live response (body not yet read), or null when it was a 401 that is being retried. */
  response: Response | null
}

/**
 * Calls one allow-listed route as the signed-in staff member. The route object comes from
 * `matchStaffRoute` (or `revealKeyRoute`), so this cannot be pointed at anything else.
 */
export async function forwardStaff(
  route: StaffRoute,
  accessToken: string,
  env: StaffEnv,
  extra: { body?: string; idempotencyKey?: string | null } = {},
): Promise<StaffForwardResult> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${accessToken}`,
    'haatbase-env': env,
    accept: route.stream ? '*/*' : 'application/json',
  }
  let body: string | undefined
  // An empty body is sent as no body and no content type: the API refuses `application/json` with nothing (feedback 34).
  if (route.body && extra.body) {
    body = extra.body
    headers['content-type'] = 'application/json'
  }
  if (route.idempotent && extra.idempotencyKey) headers['idempotency-key'] = extra.idempotencyKey
  let response: Response
  try {
    response = await fetch(`${publicEnv.apiUrl}${route.upstream}`, {
      method: route.method,
      headers,
      ...(body !== undefined ? { body } : {}),
      cache: 'no-store',
    })
  } catch {
    return { status: 502, response: null }
  }
  if (response.status === 401) {
    await response.body?.cancel()
    return { status: 401, response: null }
  }
  return { status: response.status, response }
}

export type JsonResult = { status: number; body: unknown; retryAfter?: number }

/** Like `forwardStaff`, but reads a JSON answer. For the few handlers that look at the result. */
export async function forwardStaffJson(
  route: StaffRoute,
  accessToken: string,
  env: StaffEnv,
): Promise<JsonResult> {
  const { status, response } = await forwardStaff(route, accessToken, env)
  if (!response)
    return {
      status: status === 401 ? 401 : 502,
      body: { error: { code: 'NETWORK_ERROR', message: 'Could not reach the Haatbase API.' } },
    }
  const text = await response.text()
  let body: unknown
  try {
    body = text ? JSON.parse(text) : undefined
  } catch {
    body = {
      error: {
        code: 'NON_JSON_RESPONSE',
        message: `The API answered ${response.status} with an unexpected body.`,
      },
    }
  }
  const ra = Number(response.headers.get('retry-after'))
  return { status, body, retryAfter: Number.isFinite(ra) && ra > 0 ? ra : undefined }
}

/** The list the API-keys page and the reveal check both read. */
export function listKeysRoute(): StaffRoute {
  const m = matchStaffRoute('GET', ['api-keys'], new URLSearchParams({ limit: '100' }))
  if (m.kind !== 'route') throw new Error('The api-keys rule is missing.')
  return m.route
}

/**
 * The one call that is not in the rule table: revealing a key. Only `/admin/api/api-keys/:id/reveal`
 * builds it, after its own checks, so `/admin/api/*` itself can never reach it.
 */
export function revealKeyRoute(id: string): StaffRoute {
  if (!UUID.test(id)) throw new Error('Not a key id.')
  return {
    method: 'POST',
    upstream: `/v1/admin/api-keys/${id}/reveal`,
    body: false,
    stream: false,
    idempotent: false,
    revalidates: [],
  }
}
