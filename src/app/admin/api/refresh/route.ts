import type { NextRequest } from 'next/server'
import { clearedCookies, sessionCookies } from '@/lib/session/cookies'
import { refreshSession } from '@/lib/session/api'
import {
  errorBody,
  json,
  readSessionCookies,
  redirectTo,
  rejectForeignOrigin,
} from '@/lib/session/handler-utils'
import { safeNext } from '@/lib/session/safe-next'

export const dynamic = 'force-dynamic'

function withParam(path: string, key: string, value: string) {
  const url = new URL(path, 'http://placeholder.invalid')
  url.searchParams.set(key, value)
  return url.pathname + url.search
}

/**
 * Server pages that find the access cookie gone send the browser here with a
 * `next` path. We refresh (once, shared with parallel requests) and go back.
 * `rf` carries the time of the refresh so the page can tell a loop (cookies
 * blocked) from a normal expiry later.
 */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get('next'))
  const { refreshToken } = readSessionCookies(request)
  const login = (reason: string, cookies = clearedCookies()) =>
    redirectTo(
      request,
      withParam(withParam('/admin/login', 'reason', reason), 'next', next),
      cookies,
    )

  if (!refreshToken) return login('signin')
  const result = await refreshSession(refreshToken)
  if (result.kind === 'ok')
    return redirectTo(
      request,
      withParam(next, 'rf', String(Math.floor(Date.now() / 1000))),
      sessionCookies(result.session.tokens, result.session.profile),
    )
  if (result.kind === 'rejected') return login('expired')
  // The API is down or limiting us: keep the cookies so a retry can work.
  return login('unavailable', [])
}

/** The same refresh for scripts on a page; answers JSON and never returns a token. */
export async function POST(request: NextRequest) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign
  const { refreshToken } = readSessionCookies(request)
  if (!refreshToken)
    return json(errorBody('SESSION_EXPIRED', 'Not signed in.'), 401, clearedCookies())
  const result = await refreshSession(refreshToken)
  if (result.kind === 'ok')
    return json({ ok: true }, 200, sessionCookies(result.session.tokens, result.session.profile))
  if (result.kind === 'rejected')
    return json(errorBody('SESSION_EXPIRED', 'Your session has ended.'), 401, clearedCookies())
  return json(errorBody('UPSTREAM_UNAVAILABLE', 'Try again shortly.'), 503)
}
