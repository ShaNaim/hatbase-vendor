import { describe, expect, it, vi } from 'vitest'
import { HaatbaseError } from '@/lib/haatbase/errors'
import type { CheckoutBody, CheckoutResult } from '@/features/cart/types'
import { DISTRICTS, DIVISIONS, isDistrict } from './districts'
import {
  createAttemptStore,
  isUncertain,
  memberRef,
  sameCart,
  stableStringify,
} from './idempotency'
import { createOrderTokens, ORDER_TOKEN_TTL_MS } from './order-tokens'
import { cartSignature, createOrderPlacer } from './place-order'
import { normaliseCode, normalisePhone, toAsciiDigits } from './phone'
import { paymentRedirect } from './redirect'

const memoryStorage = () => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  }
}

describe('phone numbers', () => {
  it.each([
    ['01712345678', '+8801712345678'],
    ['017-1234 5678', '+8801712345678'],
    ['০১৭১২৩৪৫৬৭৮', '+8801712345678'],
    ['8801712345678', '+8801712345678'],
    ['+8801712345678', '+8801712345678'],
    ['+৮৮০১৭১২৩৪৫৬৭৮', '+8801712345678'],
    ['008801712345678', '+8801712345678'],
    ['(+880) 1712-345678', '+8801712345678'],
    ['+14155552671', '+14155552671'],
  ])('accepts %s', (input, e164) => {
    expect(normalisePhone(input)).toEqual({ ok: true, e164 })
  })
  it.each([
    '',
    '123',
    '0171234567',
    '017123456789',
    '01212345678',
    'abc',
    '14155552671',
    '+88017123',
  ])('refuses %j', (input) => {
    expect(normalisePhone(input).ok).toBe(false)
  })
  it('converts Bengali digits and checks one-time codes', () => {
    expect(toAsciiDigits('১২৩abc৪')).toBe('123abc4')
    expect(normaliseCode('১২৩ ৪৫৬')).toBe('123456')
    expect(normaliseCode('12345')).toBeNull()
    expect(normaliseCode('12a456')).toBeNull()
  })
})

describe('districts', () => {
  it('lists 64 distinct districts in 8 divisions', () => {
    expect(DIVISIONS).toHaveLength(8)
    expect(DISTRICTS).toHaveLength(64)
    expect(new Set(DISTRICTS.map((d) => d.name)).size).toBe(64)
    expect(new Set(DISTRICTS.map((d) => d.bn)).size).toBeGreaterThanOrEqual(62)
    expect(DISTRICTS.every((d) => /[ঀ-৿]/.test(d.bn))).toBe(true)
  })
  it('uses the spellings the API accepts', () => {
    for (const n of ['Dhaka', 'Chattogram', 'Cumilla', "Cox's Bazar", 'Jashore', 'Bogura'])
      expect(isDistrict(n)).toBe(true)
    expect(isDistrict('Chittagong')).toBe(false)
  })
})

describe('idempotency attempts', () => {
  const make = () => {
    let n = 0
    let t = 1000
    const storage = memoryStorage()
    const store = createAttemptStore(
      'pk_x',
      storage,
      () => t,
      () => `key-${++n}`,
    )
    return { store, storage, tick: (ms: number) => (t += ms) }
  }
  it('reuses the key for the same body and makes a new one when the body changes', () => {
    const { store } = make()
    const a = store.begin('body-1')
    expect(store.begin('body-1').key).toBe(a.key)
    expect(store.begin('body-2').key).not.toBe(a.key)
  })
  it('survives a reload (same storage, new store object)', () => {
    const { store, storage } = make()
    const a = store.begin('body-1')
    const reloaded = createAttemptStore('pk_x', storage, () => 1000)
    expect(reloaded.current()?.key).toBe(a.key)
    expect(reloaded.begin('body-1').key).toBe(a.key)
  })
  it('forgets a finished attempt and an old one', () => {
    const { store, tick } = make()
    const a = store.begin('b')
    store.finish()
    expect(store.current()).toBeNull()
    const b = store.begin('b')
    expect(b.key).not.toBe(a.key)
    tick(13 * 3600_000)
    expect(store.begin('b').key).not.toBe(b.key)
  })
  it('does not mix stores', () => {
    const storage = memoryStorage()
    const one = createAttemptStore('pk_one', storage)
    const two = createAttemptStore('pk_two', storage)
    one.begin('x')
    expect(two.current()).toBeNull()
  })
  it('stringifies the same body the same way whatever the key order', () => {
    expect(stableStringify({ b: 1, a: { d: [1, 2], c: undefined } })).toBe(
      stableStringify({ a: { d: [1, 2] }, b: 1 }),
    )
  })
  it('knows which failures are uncertain', () => {
    expect(isUncertain({ status: 0, code: 'NETWORK_ERROR' })).toBe(true)
    expect(isUncertain({ status: 502, code: 'X' })).toBe(true)
    expect(isUncertain({ status: 503, code: 'STORE_MAINTENANCE' })).toBe(true)
    expect(isUncertain({ status: 409, code: 'IDEMPOTENCY_IN_PROGRESS' })).toBe(true)
    expect(isUncertain({ status: 409, code: 'CART_INVALID' })).toBe(false)
    expect(isUncertain({ status: 422, code: 'CONTACT_REQUIRED' })).toBe(false)
  })
})

const body = (over: Partial<CheckoutBody> = {}): CheckoutBody => ({
  shippingAddress: { name: 'A', phone: '+8801712345678', line1: 'Road 1', district: 'Dhaka' },
  shippingRateId: 'rate_1',
  paymentMethod: 'cod',
  ...over,
})
const order = {
  order: { id: 'ord_1' },
  payment: {},
  accessToken: 'tok',
} as unknown as CheckoutResult
const err = (status: number, code: string, details?: unknown) =>
  new HaatbaseError({ status, code, message: code, details })

function placer(
  checkout: (token: string, key: string, b: CheckoutBody) => Promise<CheckoutResult>,
) {
  const storage = memoryStorage()
  let n = 0
  const attempts = createAttemptStore('pk_x', storage, Date.now, () => `key-${++n}`)
  const api = { checkout: vi.fn(checkout) }
  return {
    api,
    attempts,
    storage,
    p: createOrderPlacer({ api, attempts, cartToken: () => 'cart-tok' }),
  }
}

describe('placing an order', () => {
  it('sends once for a double click', async () => {
    let release!: (r: CheckoutResult) => void
    const { api, p } = placer(() => new Promise((res) => (release = res)))
    const first = p.place(body(), 'sig')
    const second = p.place(body(), 'sig')
    release(order)
    expect(await first).toEqual({ kind: 'placed', result: order })
    expect(await second).toEqual({ kind: 'placed', result: order })
    expect(api.checkout).toHaveBeenCalledTimes(1)
  })
  it('reuses the key after a network failure, a timeout or a 500', async () => {
    const answers = [
      err(0, 'NETWORK_ERROR'),
      err(500, 'INTERNAL'),
      new DOMException('t', 'TimeoutError'),
    ]
    const { api, p } = placer(async () => {
      const a = answers.shift()
      if (a) throw a
      return order
    })
    expect((await p.place(body(), 's')).kind).toBe('uncertain')
    expect((await p.place(body(), 's')).kind).toBe('uncertain')
    expect((await p.place(body(), 's')).kind).toBe('uncertain')
    expect((await p.place(body(), 's')).kind).toBe('placed')
    const keys = api.checkout.mock.calls.map((c) => c[1])
    expect(new Set(keys)).toEqual(new Set(['key-1']))
  })
  it('uses a new key when the body changes', async () => {
    const { api, p } = placer(async () => {
      throw err(0, 'NETWORK_ERROR')
    })
    await p.place(body(), 's')
    await p.place(body({ customerNote: 'leave at gate' }), 's')
    await p.place(body({ customerNote: 'leave at gate' }), 'other cart')
    const keys = api.checkout.mock.calls.map((c) => c[1])
    expect(keys).toEqual(['key-1', 'key-2', 'key-3'])
  })
  it('gets the order back when an unanswered attempt made it and the body changed since', async () => {
    const { api, attempts, p } = placer(async (...a: unknown[]) => {
      const n = api.checkout.mock.calls.length
      if (n === 1) throw err(0, 'NETWORK_ERROR') // made on the server, answer lost
      if (a[1] === 'key-1') return order // replayed
      throw err(409, 'CART_ALREADY_CHECKED_OUT')
    })
    expect((await p.place(body(), 's')).kind).toBe('uncertain')
    const again = await p.place(body({ customerNote: 'changed' }), 's')
    expect(again).toEqual({ kind: 'placed', result: order })
    expect(api.checkout.mock.calls.map((c) => c[1])).toEqual(['key-1', 'key-2', 'key-1'])
    expect((api.checkout.mock.calls[2]?.[2] as { customerNote?: string }).customerNote).toBe(
      body().customerNote,
    )
    expect(attempts.current()).toBeNull()
  })
  it('keeps the earlier attempt while the recovery itself is unanswered', async () => {
    const { attempts, p } = placer(async (...a: unknown[]) => {
      if (a[1] === 'key-1') throw err(0, 'NETWORK_ERROR')
      throw err(409, 'CART_ALREADY_CHECKED_OUT')
    })
    await p.place(body(), 's')
    expect((await p.place(body({ customerNote: 'changed' }), 's')).kind).toBe('uncertain')
    expect(attempts.current()?.earlier?.[0]?.key).toBe('key-1')
  })
  it('uses a new key after a definite 4xx', async () => {
    const { api, p, attempts } = placer(async () => {
      throw err(409, 'CART_INVALID', {
        lines: [{ lineId: 'l1', variantId: 'v', code: 'OUT_OF_STOCK' }],
      })
    })
    const out = await p.place(body(), 's')
    expect(out).toMatchObject({ kind: 'rejected', status: 409 })
    if (out.kind === 'rejected') expect(out.view.lines).toHaveLength(1)
    expect(attempts.current()).toBeNull()
    await p.place(body(), 's')
    expect(api.checkout.mock.calls.map((c) => c[1])).toEqual(['key-1', 'key-2'])
  })
  it('keeps the key after IDEMPOTENCY_IN_PROGRESS', async () => {
    const { p, attempts } = placer(async () => {
      throw err(409, 'IDEMPOTENCY_IN_PROGRESS')
    })
    expect((await p.place(body(), 's')).kind).toBe('uncertain')
    expect(attempts.current()?.key).toBe('key-1')
  })
  it('after a reload the same body goes out with the same key', async () => {
    const first = placer(async () => {
      throw err(0, 'NETWORK_ERROR')
    })
    await first.p.place(body(), 's')
    // A new page: new objects, same sessionStorage.
    const attempts = createAttemptStore('pk_x', first.storage)
    const api = { checkout: vi.fn(async (..._a: unknown[]) => order) }
    const again = createOrderPlacer({ api, attempts, cartToken: () => 'cart-tok' })
    await again.place(body(), 's')
    expect(api.checkout.mock.calls[0]?.[1]).toBe('key-1')
  })
  it('can finish an earlier attempt from storage when the cart is gone', async () => {
    const first = placer(async () => {
      throw err(0, 'NETWORK_ERROR')
    })
    await first.p.place(body(), 's')
    // The page was closed; the order was in fact made, so the cart token is spent and forgotten.
    const attempts = createAttemptStore('pk_x', first.storage, () => 1000)
    const api = { checkout: vi.fn(async (..._a: unknown[]) => order) }
    const again = createOrderPlacer({ api, attempts, cartToken: () => null })
    expect(await again.resume()).toEqual({ kind: 'placed', result: order })
    expect(api.checkout.mock.calls[0]?.slice(0, 2)).toEqual(['cart-tok', 'key-1'])
    expect(attempts.current()).toBeNull()
    expect(await again.resume()).toMatchObject({ kind: 'rejected' })
  })
  it('clears the attempt on success', async () => {
    const { p, attempts } = placer(async () => order)
    await p.place(body(), 's')
    expect(attempts.current()).toBeNull()
  })
  it('refuses to send without a cart token', async () => {
    const storage = memoryStorage()
    const api = { checkout: vi.fn() }
    const p = createOrderPlacer({
      api,
      attempts: createAttemptStore('pk', storage),
      cartToken: () => null,
    })
    expect(await p.place(body(), 's')).toMatchObject({ kind: 'rejected' })
    expect(api.checkout).not.toHaveBeenCalled()
  })
  it('signs a cart by what is in it', () => {
    const cart = {
      id: 'c',
      items: [{ id: 'l', variantId: 'v', quantity: 1, unitPrice: 100 }],
      totals: { grandTotal: 100 },
      coupon: null,
    }
    expect(cartSignature(cart)).toBe(cartSignature({ ...cart }))
    expect(cartSignature(cart)).not.toBe(
      cartSignature({ ...cart, items: [{ id: 'l', variantId: 'v', quantity: 2, unitPrice: 100 }] }),
    )
  })
})

describe('payment redirect', () => {
  it('follows only http(s)', () => {
    expect(paymentRedirect('https://pay.example.com/s/1?x=1')).toBe(
      'https://pay.example.com/s/1?x=1',
    )
    expect(paymentRedirect('http://localhost:4000/x')).toBe('http://localhost:4000/x')
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      '/relative',
      null,
      '',
      'ftp://x.com',
      'https://u:p@x.com/',
    ])
      expect(paymentRedirect(bad)).toBeNull()
  })
})

describe('order tokens', () => {
  it('keeps a token per order for 7 days and prunes the rest', () => {
    let now = 1_000_000
    const storage = memoryStorage()
    const tokens = createOrderTokens('pk_x', () => now, storage)
    tokens.save('o1', 'tok-1')
    now += ORDER_TOKEN_TTL_MS - 1000
    tokens.save('o2', 'tok-2')
    expect(tokens.get('o1')).toBe('tok-1')
    now += 2000
    expect(tokens.get('o1')).toBeNull()
    expect(tokens.get('o2')).toBe('tok-2')
    tokens.save('o3', 'tok-3') // writing prunes o1
    expect(Object.keys(JSON.parse(storage.raw.get('haatbase.orders.pk_x') as string))).toEqual([
      'o2',
      'o3',
    ])
    expect(tokens.ids()).toHaveLength(2)
    tokens.forget('o2')
    expect(tokens.get('o2')).toBeNull()
  })
  it('is keyed by publishable key and ignores junk', () => {
    const storage = memoryStorage()
    createOrderTokens('pk_a', Date.now, storage).save('o', 't')
    expect(createOrderTokens('pk_b', Date.now, storage).get('o')).toBeNull()
    storage.setItem('haatbase.orders.pk_c', '{not json')
    expect(createOrderTokens('pk_c', Date.now, storage).get('o')).toBeNull()
    storage.setItem('haatbase.orders.pk_d', JSON.stringify({ o: { token: 5 } }))
    expect(createOrderTokens('pk_d', Date.now, storage).get('o')).toBeNull()
  })
})

describe('idempotency for a signed-in shopper', () => {
  it('uses a stable reference instead of a cart token', () => {
    expect(memberRef('cart-1')).toBe('member:cart-1')
    expect(sameCart('member:cart-1', 'member:cart-2')).toBe(true)
    expect(sameCart('tok-a', 'tok-a')).toBe(true)
    expect(sameCart('tok-a', 'tok-b')).toBe(false)
    // A guest token never counts as a member's cart, or the other way round.
    expect(sameCart('tok-a', 'member:cart-1')).toBe(false)
    expect(sameCart(undefined, 'member:x')).toBe(false)
  })
  it('keeps an earlier attempt when the order was made and a new cart has a new id', () => {
    let n = 0
    const storage = memoryStorage()
    const store = createAttemptStore('pk_m', storage, Date.now, () => `key-${++n}`)
    store.begin('body-1', { body: {}, cartToken: memberRef('cart-old') })
    // The answer was lost, the order exists, the customer now has a different live cart.
    const next = store.begin('body-1-edited', { body: {}, cartToken: memberRef('cart-new') })
    expect(next.earlier?.map((e) => e.key)).toEqual(['key-1'])
  })
  it('does not carry a guest attempt over to a member cart', () => {
    let n = 0
    const store = createAttemptStore('pk_m', memoryStorage(), Date.now, () => `key-${++n}`)
    store.begin('b1', { body: {}, cartToken: 'guest-token' })
    expect(store.begin('b2', { body: {}, cartToken: memberRef('c') }).earlier).toBeUndefined()
  })
  it('sends the same key again after a lost answer, never a second order', async () => {
    const storage = memoryStorage()
    let n = 0
    const attempts = createAttemptStore('pk_m', storage, Date.now, () => `key-${++n}`)
    const checkout = vi
      .fn<(token: string, key: string, b: CheckoutBody) => Promise<CheckoutResult>>()
      .mockRejectedValueOnce(err(0, 'NETWORK_ERROR'))
      .mockResolvedValueOnce(order)
    const p = createOrderPlacer({ api: { checkout }, attempts, cartToken: () => memberRef('c1') })
    expect((await p.place(body(), 'sig')).kind).toBe('uncertain')
    expect((await p.place(body(), 'sig')).kind).toBe('placed')
    expect(checkout.mock.calls.map((c) => c[1])).toEqual(['key-1', 'key-1'])
    expect(attempts.current()).toBeNull()
  })
  it('recovers an earlier attempt after the order was made under another cart id', async () => {
    const storage = memoryStorage()
    let n = 0
    const attempts = createAttemptStore('pk_m', storage, Date.now, () => `key-${++n}`)
    const checkout = vi
      .fn<(token: string, key: string, b: CheckoutBody) => Promise<CheckoutResult>>()
      .mockRejectedValueOnce(err(0, 'NETWORK_ERROR')) // attempt 1: answer lost
      .mockRejectedValueOnce(err(409, 'CART_ALREADY_CHECKED_OUT')) // attempt 2 sees it spent
      .mockResolvedValueOnce(order) // replay of attempt 1
    let cart = 'c1'
    const p = createOrderPlacer({ api: { checkout }, attempts, cartToken: () => memberRef(cart) })
    await p.place(body(), 'sig-1')
    cart = 'c2'
    const out = await p.place(body({ customerNote: 'changed' }), 'sig-2')
    expect(out).toEqual({ kind: 'placed', result: order })
    expect(checkout.mock.calls.map((c) => c[1])).toEqual(['key-1', 'key-2', 'key-1'])
  })
})
