import 'server-only'
import { revalidateTag } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { readTextLimited } from './body-limit'
import {
  applyCookies,
  errorBody,
  json,
  noStore,
  outcomeFailure,
  readSessionCookies,
  rejectForeignOrigin,
} from './handler-utils'
import { refreshSession } from './api'
import { hasPathTrick, IDEMPOTENCY_KEY } from './route-guards'
import { forwardStaff } from './staff-api'
import { matchStaffRoute } from './staff-rules'
import { withStaffToken } from './with-session'

/** Product and order bodies are small; this is generous for a long description and a few variants. */
export const MAX_STAFF_BODY = 256_000
/** Answer headers worth passing on: replay marker, filename, retry hint and the content type. */
const PASS = ['content-type', 'content-disposition', 'idempotent-replayed', 'retry-after']

/**
 * The signed-in staff member's calls to `/v1/admin/*`, made with the access token from the
 * httpOnly cookie and the `Haatbase-Env` of the env cookie. Only the method + path pairs in
 * `staff-rules.ts` get through. A session that cannot be renewed answers 401 `SESSION_EXPIRED`
 * and clears the cookies; the client then goes to the sign-in page.
 */
export async function handleStaffRequest(request: NextRequest, segments: readonly string[]) {
  if (request.method !== 'GET') {
    const foreign = rejectForeignOrigin(request)
    if (foreign) return foreign
  }
  const match = hasPathTrick(request.nextUrl.pathname)
    ? ({ kind: 'not_found' } as const)
    : matchStaffRoute(request.method, segments, request.nextUrl.searchParams)
  if (match.kind === 'not_found') return json(errorBody('NOT_FOUND', 'No such call.'), 404)
  if (match.kind === 'bad_query')
    return json(errorBody('VALIDATION_ERROR', `The "${match.key}" filter is not valid.`), 400)
  const { route } = match

  let body: string | undefined
  if (route.body) {
    const text = await readTextLimited(request, MAX_STAFF_BODY)
    if (text === null) return json(errorBody('PAYLOAD_TOO_LARGE', 'Too much data.'), 413)
    body = text
  }
  const keyHeader = request.headers.get('idempotency-key')
  if (keyHeader && !IDEMPOTENCY_KEY.test(keyHeader))
    return json(errorBody('VALIDATION_ERROR', 'Bad Idempotency-Key.'), 400)

  const session = readSessionCookies(request)
  const outcome = await withStaffToken(
    session,
    (token) =>
      forwardStaff(route, token, session.env, {
        ...(body ? { body } : {}),
        idempotencyKey: keyHeader,
      }),
    { refresh: refreshSession },
  )
  if (outcome.kind !== 'done') return outcomeFailure(outcome)
  const { status, response } = outcome.result
  if (!response)
    return json(
      errorBody('NETWORK_ERROR', 'Could not reach the Haatbase API.'),
      502,
      outcome.cookies,
    )

  // The storefront caches what these writes change and gets no webhook for them. Only a 2xx
  // means something changed; `expire: 0` drops the cached copy at once, not after a minute.
  if (status >= 200 && status < 300)
    for (const tag of route.revalidates) revalidateTag(tag, { expire: 0 })

  const headers = new Headers()
  for (const name of PASS) {
    const value = response.headers.get(name)
    if (value) headers.set(name, value)
  }
  const answer = new NextResponse(status === 204 || status === 304 ? null : response.body, {
    status,
    headers,
  })
  return noStore(applyCookies(answer, outcome.cookies))
}
