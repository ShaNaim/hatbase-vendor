import type { StoreApi } from '@/features/cart/api'
import { describeError, type ErrorView } from '@/features/cart/errors'
import type { CheckoutBody, CheckoutResult } from '@/features/cart/types'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { isUncertain, stableStringify, type AttemptStore } from './idempotency'

export type PlaceOutcome =
  | { kind: 'placed'; result: CheckoutResult }
  /** A definite "no": nothing was ordered and the key is spent. */
  | { kind: 'rejected'; view: ErrorView; status: number }
  /** We do not know. The same request can be sent again with the same key: it cannot order twice. */
  | { kind: 'uncertain'; view: ErrorView }

type Deps = {
  api: Pick<StoreApi, 'checkout'>
  attempts: AttemptStore
  cartToken: () => string | null
}

/**
 * Sends the checkout request with the right `Idempotency-Key`.
 *
 * While a request is on its way a second call returns that same promise instead of
 * sending another (a double click, Enter then click). `cartSignature` describes what
 * is in the cart, so a changed cart gets a new key.
 */
export function createOrderPlacer(deps: Deps) {
  let inflight: Promise<PlaceOutcome> | null = null

  async function run(body: CheckoutBody, cartSignature: string): Promise<PlaceOutcome> {
    const token = deps.cartToken()
    if (!token) {
      return { kind: 'rejected', view: { key: 'cartGone', kind: 'cart' }, status: 404 }
    }
    const attempt = deps.attempts.begin(stableStringify({ body, cart: cartSignature }), {
      body,
      cartToken: token,
    })
    return send(attempt.key, token, body)
  }

  async function send(key: string, token: string, body: CheckoutBody): Promise<PlaceOutcome> {
    try {
      const result = await deps.api.checkout(token, key, body)
      deps.attempts.finish()
      return { kind: 'placed', result }
    } catch (error) {
      if (!(error instanceof HaatbaseError)) {
        // Anything we did not expect: we cannot be sure nothing happened.
        return { kind: 'uncertain', view: describeError(error) }
      }
      const view = describeError(error)
      if (isUncertain(error)) return { kind: 'uncertain', view }
      if (view.key === 'cartAlreadyCheckedOut' || view.key === 'cartGone') {
        const recovered = await recoverEarlier()
        if (recovered) return recovered
      }
      deps.attempts.finish()
      return { kind: 'rejected', view, status: error.status }
    }
  }

  /**
   * The cart is already checked out, so an attempt whose answer never arrived may have
   * done it. Re-sending one cannot order anything new (the cart is spent): the API either
   * replays that attempt's order or refuses again.
   */
  async function recoverEarlier(): Promise<PlaceOutcome | null> {
    for (const { key, request } of deps.attempts.current()?.earlier ?? []) {
      try {
        const result = await deps.api.checkout(request.cartToken, key, request.body as CheckoutBody)
        deps.attempts.finish()
        return { kind: 'placed', result }
      } catch (error) {
        // Still unknown: keep everything stored so the shopper can press again.
        if (!(error instanceof HaatbaseError) || isUncertain(error)) {
          return { kind: 'uncertain', view: describeError(error) }
        }
      }
    }
    return null
  }

  return {
    place(body: CheckoutBody, cartSignature: string): Promise<PlaceOutcome> {
      if (inflight) return inflight
      inflight = run(body, cartSignature).finally(() => {
        inflight = null
      })
      return inflight
    },
    /**
     * Sends the stored attempt again, exactly as it was (same key, body and cart token).
     * Used after a reload when the cart is gone: if the order was made, the API replays it.
     */
    resume(): Promise<PlaceOutcome> {
      if (inflight) return inflight
      const stored = deps.attempts.current()
      if (!stored?.request) {
        return Promise.resolve({
          kind: 'rejected',
          view: { key: 'cartGone', kind: 'cart' },
          status: 404,
        })
      }
      const { body, cartToken } = stored.request
      inflight = send(stored.key, cartToken, body as CheckoutBody).finally(() => {
        inflight = null
      })
      return inflight
    },
    get busy() {
      return inflight !== null
    },
  }
}

/** What is in the cart, as text: a change of items, quantities, price or coupon gives a new key. */
export function cartSignature(cart: {
  id: string
  items: { id: string; variantId: string; quantity: number; unitPrice: number }[]
  totals: { grandTotal: number }
  coupon: { code: string | null } | null
}): string {
  return stableStringify({
    id: cart.id,
    items: cart.items.map((i) => [i.id, i.variantId, i.quantity, i.unitPrice]),
    total: cart.totals.grandTotal,
    coupon: cart.coupon?.code ?? null,
  })
}
