import 'server-only'
import { cookies } from 'next/headers'
import { CUSTOMER_ACCESS_COOKIE, CUSTOMER_REFRESH_COOKIE } from '@/lib/session/customer'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'

/**
 * Does this browser carry a shopper session cookie? The pages are dynamic, so the first
 * paint can already send a signed-out shopper to the sign-in page. The cookie may still be
 * dead (revoked elsewhere): the first call to the API then clears it and the client guard
 * takes over. Nothing here trusts the hint cookie.
 */
export async function hasSession(): Promise<boolean> {
  const jar = await cookies()
  return Boolean(jar.get(CUSTOMER_REFRESH_COOKIE)?.value || jar.get(CUSTOMER_ACCESS_COOKIE)?.value)
}

/** For pages that need a shopper: sends a signed-out one to sign-in, then back to `path`. */
export async function requireCustomer(locale: Locale, path: string): Promise<void> {
  if (await hasSession()) return
  redirect({ href: { pathname: '/account/login', query: { next: path } }, locale })
}

/** For the sign-in pages: someone who is signed in has nothing to do there. */
export async function skipIfSignedIn(locale: Locale, next: string): Promise<void> {
  if (await hasSession()) redirect({ href: next, locale })
}
