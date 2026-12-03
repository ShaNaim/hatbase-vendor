import 'server-only'
import { publicEnv } from '@/lib/env/public'
import {
  HaatbaseError,
  MissingKeyError,
  errorFromNetwork,
  errorFromResponse,
} from '@/lib/haatbase/errors'
import { PUBLISHABLE_KEY_HEADER } from '@/lib/haatbase/client'
import { createRefresher, type RefreshResult } from './refresh'
import {
  clearedCustomerCookies,
  customerCookies,
  type CustomerSession,
  type CustomerView,
} from './customer'
import type { SessionKit } from './with-session'
import type { StoreRoute } from './customer-allowlist'

type AuthBody = {
  accessToken: string
  refreshToken: string
  expiresIn: number
  customer: CustomerView & Record<string, unknown>
  cart?: { id: string; itemCount: number } | null
}

function publishableKey(): string {
  const key = publicEnv.publishableKey
  if (!key) throw new MissingKeyError('NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY')
  return key
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  try {
    return text ? JSON.parse(text) : undefined
  } catch {
    return text
  }
}

/** Only the fields the browser may see (never anything the API adds later without us choosing it). */
export function pickCustomer(c: CustomerView): CustomerView {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    emailVerified: c.emailVerified,
    phoneVerified: c.phoneVerified,
    acceptsMarketing: c.acceptsMarketing,
    whatsappOptIn: c.whatsappOptIn,
    locale: c.locale,
  }
}

function toSession(body: AuthBody): CustomerSession {
  return {
    tokens: {
      accessToken: body.accessToken,
      refreshToken: body.refreshToken,
      expiresIn: body.expiresIn,
    },
    customer: pickCustomer(body.customer),
  }
}

export type SignInKind = 'login' | 'register' | 'otp/verify'

/**
 * Login, register or OTP verification. The guest cart token (when there is one) goes
 * as `X-Cart-Token` so the API folds that cart into the customer's. Throws `HaatbaseError`.
 * Never logs or keeps the password or the code.
 */
export async function customerSignIn(
  kind: SignInKind,
  body: Record<string, unknown>,
  cartToken?: string,
): Promise<{ session: CustomerSession; cart: AuthBody['cart'] }> {
  let response: Response
  try {
    response = await fetch(`${publicEnv.apiUrl}/v1/store/auth/${kind}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        [PUBLISHABLE_KEY_HEADER]: publishableKey(),
        ...(cartToken ? { 'x-cart-token': cartToken } : {}),
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    })
  } catch (cause) {
    if (cause instanceof HaatbaseError) throw cause
    throw errorFromNetwork(cause)
  }
  const parsed = await readJson(response)
  if (!response.ok) throw errorFromResponse(response, parsed)
  const auth = parsed as AuthBody
  return { session: toSession(auth), cart: auth.cart ?? null }
}

async function callRefresh(refreshToken: string): Promise<RefreshResult<CustomerSession>> {
  let response: Response
  try {
    response = await fetch(`${publicEnv.apiUrl}/v1/store/auth/refresh`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        [PUBLISHABLE_KEY_HEADER]: publishableKey(),
      },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    })
  } catch {
    return { kind: 'unavailable', status: 0 }
  }
  const body = await readJson(response)
  if (response.ok) return { kind: 'ok', session: toSession(body as AuthBody) }
  const err = errorFromResponse(response, body)
  if (response.status === 401 || response.status === 403 || response.status === 400)
    return { kind: 'rejected', status: response.status, code: err.code }
  return { kind: 'unavailable', status: response.status, retryAfter: err.retryAfter }
}

/** Single-flight refresh shared by every handler in this process (same logic as the staff one). */
export const refreshCustomer = createRefresher<CustomerSession>(callRefresh)

export const customerKit: SessionKit<CustomerSession> = {
  refresh: refreshCustomer,
  cookiesFor: (session) => customerCookies(session),
  cleared: () => clearedCustomerCookies(),
}

/** Best effort: the caller clears the cookies whether this works or not. */
export async function customerLogout(accessToken: string): Promise<{ status: number }> {
  try {
    const response = await fetch(`${publicEnv.apiUrl}/v1/store/auth/logout`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        [PUBLISHABLE_KEY_HEADER]: publishableKey(),
        accept: 'application/json',
      },
      cache: 'no-store',
    })
    await response.body?.cancel()
    return { status: response.status }
  } catch {
    return { status: 502 }
  }
}

export type StoreForwardResult = {
  status: number
  /** The live response (body not yet read), or null when it was a 401 that is being retried. */
  response: Response | null
}

/**
 * Calls one allow-listed route as the signed-in shopper. The route object comes from
 * `matchStoreRoute`, so this cannot be pointed at anything else.
 */
export async function forwardStore(
  route: StoreRoute,
  accessToken: string,
  extra: { body?: string; idempotencyKey?: string | null } = {},
): Promise<StoreForwardResult> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${accessToken}`,
    [PUBLISHABLE_KEY_HEADER]: publishableKey(),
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
