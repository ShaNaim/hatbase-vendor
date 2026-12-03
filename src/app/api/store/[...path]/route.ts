import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { hasPathTrick, IDEMPOTENCY_KEY, matchStoreRoute } from '@/lib/session/customer-allowlist'
import { customerKit, forwardStore } from '@/lib/session/customer-api'
import {
  applyCookies,
  errorBody,
  json,
  noStore,
  outcomeFailure,
  readCustomerCookies,
  rejectForeignOrigin,
} from '@/lib/session/handler-utils'
import { withSessionToken } from '@/lib/session/with-session'

export const dynamic = 'force-dynamic'

const MAX_BODY = 100_000
/** Answer headers worth passing on: replay marker, filename, retry hint and the content type. */
const PASS = ['content-type', 'content-disposition', 'idempotent-replayed', 'retry-after']

/**
 * The signed-in shopper's calls to `/v1/store/*`, made with the access token from the
 * httpOnly cookie. Only the method + path pairs in `customer-allowlist.ts` get through; a
 * session that cannot be renewed answers 401 `SESSION_EXPIRED` and clears the cookies.
 */
async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (request.method !== 'GET') {
    const foreign = rejectForeignOrigin(request)
    if (foreign) return foreign
  }
  const { path } = await context.params
  const route = hasPathTrick(request.nextUrl.pathname)
    ? null
    : matchStoreRoute(request.method, path, request.nextUrl.searchParams)
  if (!route) return json(errorBody('NOT_FOUND', 'No such call.'), 404)

  let body: string | undefined
  if (route.body) {
    body = await request.text()
    if (body.length > MAX_BODY) return json(errorBody('PAYLOAD_TOO_LARGE', 'Too much data.'), 413)
  }
  const keyHeader = request.headers.get('idempotency-key')
  if (keyHeader && !IDEMPOTENCY_KEY.test(keyHeader))
    return json(errorBody('VALIDATION_ERROR', 'Bad Idempotency-Key.'), 400)

  const outcome = await withSessionToken(
    readCustomerCookies(request),
    (token) => forwardStore(route, token, { ...(body ? { body } : {}), idempotencyKey: keyHeader }),
    customerKit,
  )
  if (outcome.kind !== 'done') return outcomeFailure(outcome)
  const { status, response } = outcome.result
  if (!response)
    return json(
      errorBody('NETWORK_ERROR', 'Could not reach the Haatbase API.'),
      502,
      outcome.cookies,
    )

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

export const GET = handle
export const POST = handle
export const PATCH = handle
export const DELETE = handle
