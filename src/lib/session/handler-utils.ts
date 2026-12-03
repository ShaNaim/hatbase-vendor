import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import { publicEnv } from '@/lib/env/public'
import type { HaatbaseError } from '@/lib/haatbase/errors'
import { ACCESS_COOKIE, ENV_COOKIE, parseEnvCookie, REFRESH_COOKIE } from './constants'
import type { CookieSpec } from './cookies'
import { CUSTOMER_ACCESS_COOKIE, CUSTOMER_REFRESH_COOKIE } from './customer'
import { isAllowedOrigin, ownOrigin, type OriginContext } from './origin'
import type { SessionOutcome } from './with-session'

export function originContext(request: NextRequest): OriginContext {
  return {
    siteUrl: publicEnv.siteUrl,
    host: request.headers.get('host'),
    development: process.env.NODE_ENV !== 'production',
  }
}

/** The staff API answers are about one person's session: nothing may cache them. */
export function noStore<T extends Response>(response: T): T {
  response.headers.set('Cache-Control', 'no-store')
  return response
}

export function applyCookies<T extends NextResponse>(response: T, cookies: CookieSpec[]): T {
  for (const c of cookies) response.cookies.set(c.name, c.value, c.options)
  return response
}

export function json(
  body: unknown,
  status = 200,
  cookies: CookieSpec[] = [],
  headers: HeadersInit = {},
) {
  return noStore(applyCookies(NextResponse.json(body, { status, headers }), cookies))
}

export function errorBody(code: string, message: string, extra: Record<string, unknown> = {}) {
  return { error: { code, message, ...extra } }
}

/** Returns a 403 when the request does not come from this site's own pages. */
export function rejectForeignOrigin(request: NextRequest): NextResponse | null {
  const ok = isAllowedOrigin(request.headers.get('origin'), originContext(request))
  return ok
    ? null
    : json(errorBody('FORBIDDEN_ORIGIN', 'This request did not come from this site.'), 403)
}

export function readSessionCookies(request: NextRequest) {
  return {
    accessToken: request.cookies.get(ACCESS_COOKIE)?.value || undefined,
    refreshToken: request.cookies.get(REFRESH_COOKIE)?.value || undefined,
    env: parseEnvCookie(request.cookies.get(ENV_COOKIE)?.value),
  }
}

/** Absolute redirect that stays on this site. */
export function redirectTo(request: NextRequest, path: string, cookies: CookieSpec[] = []) {
  const origin = ownOrigin(originContext(request), request.nextUrl.origin)
  return noStore(applyCookies(NextResponse.redirect(new URL(path, origin), 303), cookies))
}

/** Turns a failed session outcome into the JSON answer every handler gives. */
export function outcomeFailure(outcome: Exclude<SessionOutcome<unknown>, { kind: 'done' }>) {
  if (outcome.kind === 'signed_out')
    return json(
      errorBody('SESSION_EXPIRED', 'Your session has ended. Sign in again.'),
      401,
      outcome.cookies,
    )
  return json(
    errorBody(
      'UPSTREAM_UNAVAILABLE',
      'Could not reach the platform to renew your session. Try again.',
      {
        retryAfter: outcome.retryAfter,
      },
    ),
    503,
    [],
    outcome.retryAfter ? { 'Retry-After': String(outcome.retryAfter) } : {},
  )
}

export function readCustomerCookies(request: NextRequest) {
  return {
    accessToken: request.cookies.get(CUSTOMER_ACCESS_COOKIE)?.value || undefined,
    refreshToken: request.cookies.get(CUSTOMER_REFRESH_COOKIE)?.value || undefined,
  }
}

/** An API failure as the JSON answer every handler gives (never includes what the shopper typed). */
export function apiFailure(error: HaatbaseError) {
  const status = error.status === 0 ? 502 : error.status
  return json(
    errorBody(error.code, error.message, {
      retryAfter: error.retryAfter,
      ...(error.details !== undefined ? { details: error.details } : {}),
    }),
    status,
    [],
    error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {},
  )
}
