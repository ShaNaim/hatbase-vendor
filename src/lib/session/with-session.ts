import 'server-only'
import type { RefreshResult } from './refresh'
import type { SessionTokens, CookieSpec } from './cookies'
import { clearedCookies, sessionCookies } from './cookies'
import type { Profile } from './profile'

export type SessionDeps<S extends { tokens: SessionTokens; profile: Profile }> = {
  refresh: (refreshToken: string) => Promise<RefreshResult<S>>
}

/**
 * Everything that differs between the staff and the customer session: how to renew
 * one, which cookies a renewed session sets, and which ones clear it.
 */
export type SessionKit<S extends { tokens: SessionTokens }> = {
  refresh: (refreshToken: string) => Promise<RefreshResult<S>>
  cookiesFor: (session: S) => CookieSpec[]
  cleared: () => CookieSpec[]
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
 * Staff and customers share this; each passes its own `SessionKit`.
 */
export async function withSessionToken<
  R extends { status: number },
  S extends { tokens: SessionTokens },
>(
  input: { accessToken?: string | undefined; refreshToken?: string | undefined },
  call: (accessToken: string) => Promise<R>,
  kit: SessionKit<S>,
): Promise<SessionOutcome<R>> {
  let cookies: CookieSpec[] = []
  let access = input.accessToken
  let refreshed = false

  async function doRefresh(): Promise<SessionOutcome<never> | null> {
    if (!input.refreshToken) return { kind: 'signed_out', cookies: kit.cleared() }
    const r = await kit.refresh(input.refreshToken)
    if (r.kind === 'rejected') return { kind: 'signed_out', cookies: kit.cleared() }
    if (r.kind === 'unavailable') return { kind: 'unavailable', retryAfter: r.retryAfter }
    access = r.session.tokens.accessToken
    cookies = kit.cookiesFor(r.session)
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
  if (result.status === 401 && refreshed) return { kind: 'signed_out', cookies: kit.cleared() }
  return { kind: 'done', result, cookies }
}

/** The staff session: same runner, staff cookies. Behaviour is unchanged. */
export function withStaffToken<
  R extends { status: number },
  S extends { tokens: SessionTokens; profile: Profile },
>(
  input: { accessToken?: string; refreshToken?: string; env?: 'test' | 'live' },
  call: (accessToken: string) => Promise<R>,
  deps: SessionDeps<S>,
): Promise<SessionOutcome<R>> {
  return withSessionToken(input, call, {
    refresh: deps.refresh,
    cookiesFor: (s) => sessionCookies(s.tokens, s.profile),
    cleared: () => clearedCookies(),
  })
}
