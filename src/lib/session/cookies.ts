import {
  ACCESS_COOKIE,
  COOKIE_PATH,
  DEFAULT_ACCESS_MAX_AGE_SECONDS,
  ENV_COOKIE,
  PROFILE_COOKIE,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE_SECONDS,
  type StaffEnv,
} from './constants'
import { profileCookieValue, type Profile } from './profile'

export type CookieOptions = {
  /** Always true for tokens; only a hint cookie (no token, no secret) may be readable by scripts. */
  httpOnly: boolean
  sameSite: 'lax'
  secure: boolean
  path: string
  maxAge: number
}
export type CookieSpec = { name: string; value: string; options: CookieOptions }

/** What the login and refresh endpoints return. Never leaves the server. */
export type SessionTokens = { accessToken: string; refreshToken: string; expiresIn?: number }

/** Shared by the staff and customer sessions: only the path (and the hint's `httpOnly`) differ. */
export function cookieOptions(
  maxAge: number,
  secure: boolean = process.env.NODE_ENV === 'production',
  path: string = COOKIE_PATH,
  httpOnly = true,
): CookieOptions {
  return { httpOnly, sameSite: 'lax', secure, path, maxAge }
}

/** Seconds an access cookie lives: what the API said, else the default. */
export function accessMaxAge(expiresIn: number | undefined): number {
  return Math.max(
    1,
    Math.floor(expiresIn && expiresIn > 0 ? expiresIn : DEFAULT_ACCESS_MAX_AGE_SECONDS),
  )
}

/** Cookies to set after a login or refresh. The env cookie is only set when given. */
export function sessionCookies(
  tokens: SessionTokens,
  profile: Profile,
  opts: { env?: StaffEnv; secure?: boolean } = {},
): CookieSpec[] {
  const access = accessMaxAge(tokens.expiresIn)
  const specs: CookieSpec[] = [
    { name: ACCESS_COOKIE, value: tokens.accessToken, options: cookieOptions(access, opts.secure) },
    {
      name: REFRESH_COOKIE,
      value: tokens.refreshToken,
      options: cookieOptions(REFRESH_MAX_AGE_SECONDS, opts.secure),
    },
    {
      name: PROFILE_COOKIE,
      value: profileCookieValue(profile),
      options: cookieOptions(REFRESH_MAX_AGE_SECONDS, opts.secure),
    },
  ]
  if (opts.env)
    specs.push({
      name: ENV_COOKIE,
      value: opts.env,
      options: cookieOptions(REFRESH_MAX_AGE_SECONDS, opts.secure),
    })
  return specs
}

/** Expire everything, with the same path and flags the cookies were set with. */
export function clearedCookies(secure?: boolean): CookieSpec[] {
  return [ACCESS_COOKIE, REFRESH_COOKIE, PROFILE_COOKIE, ENV_COOKIE].map((name) => ({
    name,
    value: '',
    options: cookieOptions(0, secure),
  }))
}
