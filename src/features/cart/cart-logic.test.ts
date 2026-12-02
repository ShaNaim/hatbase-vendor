import { describe, expect, it, vi } from 'vitest'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { createStoreApi } from './api'
import { CartController, CartGoneError, type CartApi } from './controller'
import { describeError } from './errors'
import { createTokenStore } from './token-store'
import type { Cart } from './types'

const cartOf = (over: Partial<Cart> = {}): Cart =>
  ({ id: 'c1', status: 'active', items: [], ...over }) as Cart
const err = (status: number, code: string, details?: unknown, retryAfter?: number) =>
  new HaatbaseError({ status, code, message: code, details, retryAfter })

function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  }
}
class FakeWindow {
  handlers: ((e: Event) => void)[] = []
  addEventListener(_t: string, h: (e: Event) => void) {
    this.handlers.push(h)
  }
  removeEventListener(_t: string, h: (e: Event) => void) {
    this.handlers = this.handlers.filter((x) => x !== h)
  }
  fire(key: string | null) {
    this.handlers.forEach((h) => h({ key } as unknown as Event))
  }
}

function setup(over: Partial<Record<keyof CartApi, unknown>> = {}) {
  const storage = memoryStorage()
  const win = new FakeWindow()
  const tokens = createTokenStore('pk_a', storage, win as unknown as Window)
  let n = 0
  const api = {
    createCart: vi.fn(async () => ({ cart: cartOf(), token: `tok-${++n}` })),
    getCart: vi.fn(async () => cartOf()),
    addItem: vi.fn(async () => cartOf()),
    updateItem: vi.fn(async () => cartOf()),
    removeItem: vi.fn(async () => cartOf()),
    applyCoupon: vi.fn(async () => cartOf()),
    removeCoupon: vi.fn(async () => cartOf()),
    ...over,
  } as unknown as { [K in keyof CartApi]: ReturnType<typeof vi.fn> }
  const controller = new CartController({ api: api as unknown as CartApi, tokens })
  return { api, tokens, controller, storage, win }
}

describe('token store', () => {
  it('is keyed by publishable key', () => {
    const storage = memoryStorage()
    createTokenStore('pk_a', storage, null).set('one')
    expect(createTokenStore('pk_b', storage, null).get()).toBeNull()
    expect(createTokenStore('pk_a', storage, null).get()).toBe('one')
  })
  it('tells listeners about changes here and in other tabs', () => {
    const { tokens, win } = setup()
    const heard = vi.fn()
    const off = tokens.subscribe(heard)
    tokens.set('x')
    expect(heard).toHaveBeenCalledTimes(1)
    win.fire('haatbase.cart.pk_a') // another tab replaced the token
    win.fire('haatbase.cart-bump.pk_a') // another tab changed the cart
    win.fire('something-else')
    expect(heard).toHaveBeenCalledTimes(3)
    off()
    expect(win.handlers).toHaveLength(0)
  })
  it('works when storage throws', () => {
    const bad = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    const t = createTokenStore('pk', bad, null)
    expect(t.get()).toBeNull()
    t.set('x')
    t.clear()
  })
})

describe('CartController', () => {
  it('makes no request for a visitor who never added anything', async () => {
    const { api, controller } = setup()
    expect(await controller.read()).toBeNull()
    expect(api.getCart).not.toHaveBeenCalled()
    expect(api.createCart).not.toHaveBeenCalled()
  })

  it('creates the cart once for many fast adds (single flight)', async () => {
    const { api, controller, tokens } = setup()
    await Promise.all([controller.add('v1', 1), controller.add('v2', 1), controller.add('v3', 2)])
    expect(api.createCart).toHaveBeenCalledTimes(1)
    expect(api.addItem).toHaveBeenCalledTimes(3)
    expect(api.addItem.mock.calls.every((c) => c[0] === 'tok-1')).toBe(true)
    expect(tokens.get()).toBe('tok-1')
  })

  it('another tab that already made a cart wins: no second cart', async () => {
    const { api, controller, tokens } = setup()
    // The lock lets "the other tab" store its token before we get our turn.
    const c2 = new CartController({
      api: api as unknown as CartApi,
      tokens,
      lock: async (_n, run) => {
        tokens.set('from-other-tab')
        return run()
      },
    })
    await c2.add('v1', 1)
    expect(api.createCart).not.toHaveBeenCalled()
    expect(api.addItem.mock.calls[0]?.[0]).toBe('from-other-tab')
    void controller
  })

  it('drops a spent token and starts a fresh cart without losing the click', async () => {
    const { api, controller, tokens } = setup()
    tokens.set('old')
    api.addItem.mockRejectedValueOnce(err(404, 'CART_NOT_FOUND'))
    await controller.add('v1', 3)
    expect(api.createCart).toHaveBeenCalledTimes(1)
    expect(api.addItem).toHaveBeenLastCalledWith('tok-1', 'v1', 3)
    expect(tokens.get()).toBe('tok-1')
  })

  it('read() drops a token the API does not know, or a converted cart', async () => {
    const { api, controller, tokens } = setup()
    tokens.set('old')
    api.getCart.mockRejectedValueOnce(err(404, 'CART_NOT_FOUND'))
    expect(await controller.read()).toBeNull()
    expect(tokens.get()).toBeNull()
    tokens.set('t2')
    api.getCart.mockResolvedValueOnce(cartOf({ status: 'converted' }))
    expect(await controller.read()).toBeNull()
    expect(tokens.get()).toBeNull()
  })

  it('other failures keep the token and the error', async () => {
    const { api, controller, tokens } = setup()
    tokens.set('t')
    api.getCart.mockRejectedValueOnce(err(0, 'NETWORK_ERROR'))
    await expect(controller.read()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    expect(tokens.get()).toBe('t')
  })

  it('updates on a gone cart say so', async () => {
    const { api, controller, tokens } = setup()
    tokens.set('t')
    api.updateItem.mockRejectedValueOnce(err(404, 'CART_NOT_FOUND'))
    await expect(controller.setQuantity('l1', 2)).rejects.toBeInstanceOf(CartGoneError)
    expect(tokens.get()).toBeNull()
    await expect(controller.remove('l1')).rejects.toBeInstanceOf(CartGoneError)
  })

  it('rapid quantity clicks on one line end on the last value, one request at a time', async () => {
    const { api, controller, tokens } = setup()
    tokens.set('t')
    let active = 0
    let overlap = 0
    const seen: number[] = []
    api.updateItem.mockImplementation(async (_t: string, _l: string, q: number) => {
      active++
      overlap = Math.max(overlap, active)
      await new Promise((r) => setTimeout(r, 5))
      seen.push(q)
      active--
      return cartOf()
    })
    const calls = [2, 3, 4, 5, 6, 5, 4].map((q) => controller.setQuantity('l1', q))
    await Promise.all(calls)
    expect(overlap).toBe(1)
    expect(seen.at(-1)).toBe(4)
    expect(seen.length).toBeLessThan(7)
  })

  it('serialises different lines and removal too', async () => {
    const { api, controller, tokens } = setup()
    tokens.set('t')
    let active = 0
    let overlap = 0
    const slow = async () => {
      active++
      overlap = Math.max(overlap, active)
      await new Promise((r) => setTimeout(r, 3))
      active--
      return cartOf()
    }
    api.updateItem.mockImplementation(slow)
    api.removeItem.mockImplementation(slow)
    api.applyCoupon.mockImplementation(slow)
    await Promise.all([
      controller.setQuantity('a', 2),
      controller.setQuantity('b', 2),
      controller.remove('c'),
      controller.applyCoupon('X'),
    ])
    expect(overlap).toBe(1)
  })

  it('a failed update does not block the next one', async () => {
    const { api, controller, tokens } = setup()
    tokens.set('t')
    api.updateItem.mockRejectedValueOnce(err(409, 'INSUFFICIENT_STOCK', { available: 2 }))
    await expect(controller.setQuantity('l', 9)).rejects.toMatchObject({
      code: 'INSUFFICIENT_STOCK',
    })
    await expect(controller.setQuantity('l', 2)).resolves.toBeTruthy()
    expect(api.updateItem).toHaveBeenLastCalledWith('t', 'l', 2)
  })
})

describe('error messages', () => {
  it('maps the add-to-cart errors', () => {
    expect(describeError(err(409, 'INSUFFICIENT_STOCK', { available: 3 }))).toMatchObject({
      key: 'insufficientStock',
      values: { available: 3 },
    })
    expect(describeError(err(409, 'INSUFFICIENT_STOCK', { available: 0 })).key).toBe('outOfStock')
    expect(describeError(err(404, 'VARIANT_NOT_FOUND')).key).toBe('variantNotFound')
    expect(describeError(err(422, 'CART_LINE_LIMIT')).key).toBe('cartLineLimit')
    expect(describeError(err(422, 'QUANTITY_LIMIT', { max: 99 }))).toMatchObject({
      key: 'quantityLimit',
      values: { max: 99 },
    })
    expect(describeError(err(429, 'RATE_LIMITED', undefined, 42))).toMatchObject({
      key: 'rateLimitedWait',
      retryAfter: 42,
    })
    expect(describeError(err(429, 'RATE_LIMITED')).key).toBe('rateLimited')
    expect(describeError(err(0, 'NETWORK_ERROR')).key).toBe('network')
    expect(describeError(err(502, 'NON_JSON_RESPONSE')).key).toBe('server')
    expect(describeError(new Error('x')).key).toBe('generic')
    expect(describeError(new CartGoneError()).key).toBe('cartGone')
  })
  it('maps every coupon and checkout code', () => {
    const codes = [
      'COUPON_NOT_FOUND',
      'COUPON_NOT_STARTED',
      'COUPON_EXPIRED',
      'COUPON_USAGE_LIMIT',
      'COUPON_NOT_APPLICABLE',
      'COUPON_CUSTOMER_LIMIT',
      'CART_ALREADY_CHECKED_OUT',
      'CART_EMPTY',
      'CONTACT_REQUIRED',
      'PHONE_REQUIRED',
      'INVALID_DISTRICT',
      'SHIPPING_RATE_NOT_AVAILABLE',
      'COD_NOT_AVAILABLE',
      'PAYMENT_METHOD_UNAVAILABLE',
      'STORE_READ_ONLY',
      'STORE_MAINTENANCE',
      'PLAN_LIMIT_REACHED',
      'IDEMPOTENCY_IN_PROGRESS',
      'IDEMPOTENCY_KEY_REUSED',
      'OTP_INVALID',
      'OTP_EXPIRED',
      'ORDER_NOT_PENDING',
      'ORDER_NOT_AWAITING_CONFIRMATION',
      'ORDER_NOT_FOUND',
      'RECOVERY_TOKEN_INVALID',
    ]
    for (const code of codes) expect(describeError(err(409, code)).key).not.toBe('generic')
    expect(describeError(err(503, 'STORE_MAINTENANCE')).key).toBe('storeMaintenance')
    expect(describeError(err(402, 'PLAN_LIMIT_REACHED')).key).toBe('planLimit')
    expect(describeError(err(429, 'OTP_ATTEMPTS_EXCEEDED')).key).toBe('otpAttempts')
    expect(describeError(err(422, 'COUPON_MIN_SUBTOTAL', { minSubtotal: 50000 }))).toMatchObject({
      key: 'couponMinSubtotal',
      values: { minPaisa: 50000 },
    })
  })
  it('passes the lines of a failed checkout on', () => {
    const v = describeError(
      err(409, 'CART_INVALID', {
        lines: [{ lineId: 'l1', variantId: 'v1', code: 'PRICE_CHANGED', from: 100, to: 120 }],
      }),
    )
    expect(v.lines).toEqual([
      { lineId: 'l1', variantId: 'v1', code: 'PRICE_CHANGED', from: 100, to: 120 },
    ])
  })
})

describe('store api over fetch', () => {
  it('sends the publishable key and cart token, and reads the answer', async () => {
    const seen: Request[] = []
    const f = vi.fn(async (req: Request) => {
      seen.push(req)
      return new Response(JSON.stringify({ data: cartOf(), token: 'tk' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    })
    const api = createStoreApi({
      apiUrl: 'http://api.test',
      publishableKey: 'pk_test_1',
      fetch: f as never,
    })
    const made = await api.createCart()
    expect(made.token).toBe('tk')
    await api.addItem('cart-token', 'var1', 2)
    expect(seen[1]?.headers.get('x-cart-token')).toBe('cart-token')
    expect(seen[1]?.headers.get('x-haatbase-key')).toBe('pk_test_1')
    expect(await seen[1]?.json()).toEqual({ variantId: 'var1', quantity: 2 })
  })
  it('turns an API error body into a HaatbaseError with details', async () => {
    const f = async () =>
      new Response(
        JSON.stringify({
          error: { code: 'INSUFFICIENT_STOCK', message: 'm', details: { available: 1 } },
        }),
        { status: 409, headers: { 'content-type': 'application/json' } },
      )
    const api = createStoreApi({
      apiUrl: 'http://api.test',
      publishableKey: 'pk',
      fetch: f as never,
    })
    await expect(api.addItem('t', 'v', 5)).rejects.toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      details: { available: 1 },
    })
  })
})
