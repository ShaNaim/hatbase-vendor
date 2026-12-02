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
}

/**
 * Every call the browser makes to `/v1/store/*`, straight to the API with the
 * publishable key (rate limits are per caller IP, so nothing is proxied).
 * Tokens are passed in; this file stores nothing.
 */
export function createStoreApi(options: CartApiOptions) {
  const doFetch = (request: Request) => (options.fetch ?? globalThis.fetch)(request)
  const client = makeClient<StorePaths>(
    options.apiUrl,
    { [PUBLISHABLE_KEY_HEADER]: options.publishableKey },
    doFetch,
  )
  const signal = () => AbortSignal.timeout(options.timeoutMs ?? 20_000)
  const cartHeader = (token: string) => ({ 'x-cart-token': token })

  return {
    async createCart(): Promise<{ cart: Cart; token: string }> {
      const body = await unwrap(client.POST('/v1/store/cart', { signal: signal() }))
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
          params: { path: { id }, header: { 'x-order-token': orderToken } },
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
          params: { path: { id }, header: { 'x-order-token': orderToken } },
          body: { otp },
          signal: signal(),
        }),
      )
      return body.data
    },
    async resendCode(id: string, orderToken: string): Promise<void> {
      await unwrap(
        client.POST('/v1/store/orders/{id}/confirm/resend', {
          params: { path: { id }, header: { 'x-order-token': orderToken } },
          signal: signal(),
        }),
      )
    },
    async startPayment(id: string, orderToken: string, returnUrl?: string) {
      const body = await unwrap(
        client.POST('/v1/store/orders/{id}/payments', {
          params: { path: { id }, header: { 'x-order-token': orderToken } },
          body: returnUrl ? { returnUrl } : {},
          signal: signal(),
        }),
      )
      return body.data.payment
    },
    /** The invoice as a Blob, fetched with the header (a plain link could not send it). */
    async invoicePdf(id: string, orderToken: string): Promise<Blob> {
      const url = `${options.apiUrl}/v1/store/orders/${encodeURIComponent(id)}/invoice.pdf`
      let res: Response
      try {
        res = await (options.fetch ?? globalThis.fetch)(
          new Request(url, {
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
