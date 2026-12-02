import 'server-only'
import type { RefreshResult } from './refresh'
import type { SessionTokens, CookieSpec } from './cookies'
import { clearedCookies, sessionCookies } from './cookies'
import type { Profile } from './profile'

export type SessionDeps<S extends { tokens: SessionTokens; profile: Profile }> = {
  refresh: (refreshToken: string) => Promise<RefreshResult<S>>
}

export type SessionOutcome<R> =
  | { kind: 'done'; result: R; cookies: CookieSpec[] }
  /** No usable session: no cookies, or the refresh token was refused. */
  | { kind: 'signed_out'; cookies: CookieSpec[] }
  /** The API could not be reached to renew the session. Cookies are left alone. */
  | { kind: 'unavailable'; retryAfter?: number }

/**
 * Runs `call` with the access token from the cookie. When that token is
 * missing, or the API answers 401, it refreshes (once, shared with every other
 * request) and tries again. Refreshing happens only here, in handlers.
 */
export async function withStaffToken<
  R extends { status: number },
  S extends { tokens: SessionTokens; profile: Profile },
>(
  input: { accessToken?: string; refreshToken?: string; env?: 'test' | 'live' },
  call: (accessToken: string) => Promise<R>,
  deps: SessionDeps<S>,
): Promise<SessionOutcome<R>> {
  let cookies: CookieSpec[] = []
  let access = input.accessToken
  let refreshed = false

  async function doRefresh(): Promise<SessionOutcome<never> | null> {
    if (!input.refreshToken) return { kind: 'signed_out', cookies: clearedCookies() }
    const r = await deps.refresh(input.refreshToken)
    if (r.kind === 'rejected') return { kind: 'signed_out', cookies: clearedCookies() }
    if (r.kind === 'unavailable') return { kind: 'unavailable', retryAfter: r.retryAfter }
    access = r.session.tokens.accessToken
    cookies = sessionCookies(r.session.tokens, r.session.profile)
    refreshed = true
    return null
  }

  if (!access) {
    const stop = await doRefresh()
    if (stop) return stop
  }
  let result = await call(access as string)
  if (result.status === 401 && !refreshed) {
    const stop = await doRefresh()
    if (stop) return stop
    result = await call(access as string)
  }
  if (result.status === 401 && refreshed) return { kind: 'signed_out', cookies: clearedCookies() }
  return { kind: 'done', result, cookies }
}
