import { REFRESH_MAX_AGE_SECONDS } from './constants'
import { accessMaxAge, cookieOptions, type CookieSpec, type SessionTokens } from './cookies'
import { parseLocalPath } from './safe-next'

/**
 * The shopper's session. Unlike the staff cookies these cover the whole site
 * (`Path=/`): the storefront pages and the `/api/account` and `/api/store` handlers
 * all need them. The names differ from the staff ones so the two never mix.
 */
export const CUSTOMER_COOKIE_PATH = '/'
export const CUSTOMER_ACCESS_COOKIE = 'hb_c_at'
export const CUSTOMER_REFRESH_COOKIE = 'hb_c_rt'
/**
 * A hint for scripts ("someone is signed in, and this is their first name"), so cached
 * catalogue pages can stay static and still show an account link. It holds NO token and
 * nothing but a short display name; the server never trusts it.
 */
export const CUSTOMER_HINT_COOKIE = 'hb_c_hint'
export const HINT_NAME_MAX = 24

export type CustomerSession = {
  tokens: SessionTokens
  customer: CustomerView
}

/** The part of the API's customer object this site passes on to the browser. */
export type CustomerView = {
  id: string
  name: string
  email: string | null
  phone: string | null
  emailVerified: boolean
  phoneVerified: boolean
  acceptsMarketing: boolean
  whatsappOptIn: boolean
  locale: string | null
}

/** Shortened to a first name's worth of characters (counted as letters, not bytes). */
export function hintValue(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? ''
  const clipped = Array.from(first).slice(0, HINT_NAME_MAX).join('')
  return clipped === '' ? '-' : clipped
}

/** Reads the customer object out of an API answer, or null when it is not one. */
export function pickView(value: unknown): CustomerView | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  if (typeof v.id !== 'string' || typeof v.name !== 'string') return null
  const str = (x: unknown) => (typeof x === 'string' ? x : null)
  return {
    id: v.id,
    name: v.name,
    email: str(v.email),
    phone: str(v.phone),
    emailVerified: v.emailVerified === true,
    phoneVerified: v.phoneVerified === true,
    acceptsMarketing: v.acceptsMarketing === true,
    whatsappOptIn: v.whatsappOptIn === true,
    locale: str(v.locale),
  }
}

export function hintCookie(name: string, secure?: boolean): CookieSpec {
  return {
    name: CUSTOMER_HINT_COOKIE,
    value: hintValue(name),
    options: cookieOptions(REFRESH_MAX_AGE_SECONDS, secure, CUSTOMER_COOKIE_PATH, false),
  }
}

export function customerCookies(
  session: CustomerSession,
  opts: { secure?: boolean } = {},
): CookieSpec[] {
  const { tokens, customer } = session
  return [
    {
      name: CUSTOMER_ACCESS_COOKIE,
      value: tokens.accessToken,
      options: cookieOptions(
        accessMaxAge(tokens.expiresIn),
        opts.secure,
        CUSTOMER_COOKIE_PATH,
        true,
      ),
    },
    {
      name: CUSTOMER_REFRESH_COOKIE,
      value: tokens.refreshToken,
      options: cookieOptions(REFRESH_MAX_AGE_SECONDS, opts.secure, CUSTOMER_COOKIE_PATH, true),
    },
    hintCookie(customer.name, opts.secure),
  ]
}

/** Expire everything, with the same path and flags the cookies were set with. */
export function clearedCustomerCookies(secure?: boolean): CookieSpec[] {
  return [
    [CUSTOMER_ACCESS_COOKIE, true],
    [CUSTOMER_REFRESH_COOKIE, true],
    [CUSTOMER_HINT_COOKIE, false],
  ].map(([name, httpOnly]) => ({
    name: name as string,
    value: '',
    options: cookieOptions(0, secure, CUSTOMER_COOKIE_PATH, httpOnly as boolean),
  }))
}

const LOCALE_PREFIX = /^\/(?:en|bn)(?=\/|$)/
const AUTH_PAGES = /^\/account\/(?:login|register|forgot|reset|verify-email)(?:\/|$)/

/**
 * Where to go after signing in: a path on this site, without the language prefix
 * (the router adds it). Handlers, other sites and the sign-in pages themselves fall
 * back, so `next` can never be used to leave the site or to loop.
 */
export function safeCustomerNext(raw: unknown, fallback = '/account'): string {
  const url = parseLocalPath(raw)
  if (!url) return fallback
  const pathname = url.pathname.replace(LOCALE_PREFIX, '') || '/'
  if (!pathname.startsWith('/')) return fallback
  if (/^\/(?:api|admin|_next|_vercel)(?:\/|$)/.test(pathname)) return fallback
  if (pathname.split('/').some((part) => part === '..' || part === '.')) return fallback
  if (AUTH_PAGES.test(pathname)) return fallback
  return pathname + url.search
}
