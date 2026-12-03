import { errorFromNetwork, errorFromResponse, unwrap } from '@/lib/haatbase/errors'
import { makeClient, PUBLISHABLE_KEY_HEADER, type StorePaths } from '@/lib/haatbase/client'
import type {
  CheckoutBody,
  CheckoutResult,
  Cart,
  Order,
  ShippingRates,
  TrackedOrder,
} from './types'

export type CartApiOptions = {
  apiUrl: string
  publishableKey: string
  /** Looked up on every call, so a test can swap `globalThis.fetch`. */
  fetch?: typeof fetch
  timeoutMs?: number
  /**
   * A signed-in shopper: every call goes to this site's own `/api/store` proxy, which adds the
   * access token from the httpOnly cookie. No cart token, order token or key is sent from here.
   */
  member?: { origin: string; onExpired?: () => void }
}

/** The proxy lives at `/api/store/*`; the typed client asks for `/v1/store/*`, so the path is rewritten. */
export function memberFetch(
  origin: string,
  doFetch: typeof fetch,
  onExpired?: () => void,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const url = request.url.replace(`${origin}/api/v1/store/`, `${origin}/api/store/`)
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
    const response = await doFetch(
      new Request(url, {
        method: request.method,
        headers: request.headers,
        ...(hasBody ? { body: await request.arrayBuffer() } : {}),
        signal: request.signal,
        credentials: 'same-origin',
        cache: 'no-store',
      }),
    )
    if (response.status === 401 && onExpired) {
      const body: unknown = await response
        .clone()
        .json()
        .catch(() => undefined)
      const code = (body as { error?: { code?: unknown } } | undefined)?.error?.code
      if (code === 'SESSION_EXPIRED') onExpired()
    }
    return response
  }
}

/** What stands in for the cart token when the session cookie identifies the cart. */
export const MEMBER_CART_TOKEN = 'session'

/**
 * Every call the browser makes to `/v1/store/*`, straight to the API with the
 * publishable key (rate limits are per caller IP, so nothing is proxied).
 * Tokens are passed in; this file stores nothing.
 */
export function createStoreApi(options: CartApiOptions) {
  const member = options.member
  const rawFetch: typeof fetch = (input, init) => (options.fetch ?? globalThis.fetch)(input, init)
  const doFetch = member
    ? memberFetch(member.origin, rawFetch, member.onExpired)
    : (request: Request) => (options.fetch ?? globalThis.fetch)(request)
  const client = makeClient<StorePaths>(
    member ? `${member.origin}/api` : options.apiUrl,
    member ? {} : { [PUBLISHABLE_KEY_HEADER]: options.publishableKey },
    doFetch,
  )
  const signal = () => AbortSignal.timeout(options.timeoutMs ?? 20_000)
  // A signed-in shopper has no cart or order token: the cookie behind the proxy says who it is.
  const cartHeader = (token: string) =>
    ({ 'x-cart-token': member ? undefined : token }) as { 'x-cart-token': string }
  const orderHeader = (token: string) =>
    ({ 'x-order-token': member ? undefined : token }) as { 'x-order-token': string }

  return {
    async createCart(): Promise<{ cart: Cart; token: string }> {
      const body = await unwrap(client.POST('/v1/store/cart', { signal: signal() }))
      if (member) return { cart: body.data, token: MEMBER_CART_TOKEN }
      if (!body.token) throw new Error('The API returned no cart token')
      return { cart: body.data, token: body.token }
    },
    async getCart(token: string): Promise<Cart> {
      const body = await unwrap(
        client.GET('/v1/store/cart', { params: { header: cartHeader(token) }, signal: signal() }),
      )
      return body.data
    },
    async addItem(token: string, variantId: string, quantity: number): Promise<Cart> {
      const body = await unwrap(
        client.POST('/v1/store/cart/items', {
          params: { header: cartHeader(token) },
          body: { variantId, quantity },
          signal: signal(),
        }),
      )
      return body.data
    },
    async updateItem(token: string, lineId: string, quantity: number): Promise<Cart> {
      const body = await unwrap(
        client.PATCH('/v1/store/cart/items/{id}', {
          params: { path: { id: lineId }, header: cartHeader(token) },
          body: { quantity },
          signal: signal(),
        }),
      )
      return body.data
    },
    async removeItem(token: string, lineId: string): Promise<Cart> {
      const body = await unwrap(
        client.DELETE('/v1/store/cart/items/{id}', {
          params: { path: { id: lineId }, header: cartHeader(token) },
          signal: signal(),
        }),
      )
      return body.data
    },
    async applyCoupon(token: string, code: string): Promise<Cart> {
      const body = await unwrap(
        client.POST('/v1/store/cart/coupon', {
          params: { header: cartHeader(token) },
          body: { code },
          signal: signal(),
        }),
      )
      return body.data
    },
    async removeCoupon(token: string): Promise<Cart> {
      const body = await unwrap(
        client.DELETE('/v1/store/cart/coupon', {
          params: { header: cartHeader(token) },
          signal: signal(),
        }),
      )
      return body.data
    },
    async recover(recoveryToken: string): Promise<{ cart: Cart; token: string | null }> {
      const body = await unwrap(
        client.POST('/v1/store/cart/recover', {
          body: { token: recoveryToken },
          signal: signal(),
        }),
      )
      return { cart: body.data, token: body.token }
    },
    async shippingRates(token: string, district: string): Promise<ShippingRates> {
      const body = await unwrap(
        client.GET('/v1/store/cart/shipping-rates', {
          params: { query: { district }, header: cartHeader(token) },
          signal: signal(),
        }),
      )
      return body.data
    },
    /** A long timeout: the order may be made even when we stop waiting (see idempotency.ts). */
    async checkout(
      token: string,
      idempotencyKey: string,
      body: CheckoutBody,
    ): Promise<CheckoutResult> {
      const res = await unwrap(
        client.POST('/v1/store/checkout', {
          params: { header: { ...cartHeader(token), 'idempotency-key': idempotencyKey } },
          body,
          signal: AbortSignal.timeout(options.timeoutMs ?? 45_000),
        }),
      )
      return res.data
    },
    async getOrder(id: string, orderToken: string): Promise<Order> {
      const body = await unwrap(
        client.GET('/v1/store/orders/{id}', {
          params: { path: { id }, header: orderHeader(orderToken) },
          signal: signal(),
        }),
      )
      return body.data
    },
    async trackOrder(number: string, phone: string): Promise<TrackedOrder> {
      const body = await unwrap(
        client.GET('/v1/store/orders/track', {
          params: { query: { number, phone } },
          signal: signal(),
        }),
      )
      return body.data
    },
    async confirmOrder(id: string, orderToken: string, otp: string): Promise<Order> {
      const body = await unwrap(
        client.POST('/v1/store/orders/{id}/confirm', {
          params: { path: { id }, header: orderHeader(orderToken) },
          body: { otp },
          signal: signal(),
        }),
      )
      return body.data
    },
    async resendCode(id: string, orderToken: string): Promise<void> {
      await unwrap(
        client.POST('/v1/store/orders/{id}/confirm/resend', {
          params: { path: { id }, header: orderHeader(orderToken) },
          signal: signal(),
        }),
      )
    },
    async startPayment(id: string, orderToken: string, returnUrl?: string) {
      const body = await unwrap(
        client.POST('/v1/store/orders/{id}/payments', {
          params: { path: { id }, header: orderHeader(orderToken) },
          body: returnUrl ? { returnUrl } : {},
          signal: signal(),
        }),
      )
      return body.data.payment
    },
    /** The invoice as a Blob, fetched with the header (a plain link could not send it). */
    async invoicePdf(id: string, orderToken: string): Promise<Blob> {
      const path = `/v1/store/orders/${encodeURIComponent(id)}/invoice.pdf`
      let res: Response
      try {
        res = member
          ? await doFetch(new Request(`${member.origin}/api${path}`, { signal: signal() }))
          : await (options.fetch ?? globalThis.fetch)(
              new Request(`${options.apiUrl}${path}`, {
                headers: {
                  [PUBLISHABLE_KEY_HEADER]: options.publishableKey,
                  'x-order-token': orderToken,
                },
                signal: signal(),
              }),
            )
      } catch (cause) {
        throw errorFromNetwork(cause)
      }
      if (!res.ok) {
        const body: unknown = await res.json().catch(() => undefined)
        throw errorFromResponse(res, body)
      }
      return res.blob()
    },
  }
}

export type StoreApi = ReturnType<typeof createStoreApi>
