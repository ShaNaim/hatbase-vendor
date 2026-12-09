// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAuthStore, readHint } from '@/features/account/auth-state'
import { createSessionClient } from '@/features/account/session-client'
import { createAccountApi } from '@/features/account/api'
import { createStoreApi, MEMBER_CART_TOKEN } from '@/features/cart/api'
import { CartProvider, useCart, useCartActions, useCartContext } from '@/features/cart/provider'
import { createMemberTokenStore, createTokenStore } from '@/features/cart/token-store'

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY = 'pk_test_unit'
  process.env.NEXT_PUBLIC_HAATBASE_API_URL = 'http://api.test'
})

const ORIGIN = window.location.origin
const cart = (n = 0) => ({
  id: 'cart-1',
  status: 'active',
  currency: 'BDT',
  items: Array.from({ length: n }, (_, i) => ({ id: `l${i}` })),
  itemCount: n,
  totals: { grandTotal: 0 },
  coupon: null,
  ok: true,
})
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

type Call = { url: string; method: string; headers: Headers; body: string }
function stubFetch(handler: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request =
        input instanceof Request ? input : new Request(new URL(String(input), ORIGIN), init)
      const call: Call = {
        url: request.url,
        method: request.method,
        headers: request.headers,
        body: request.method === 'GET' ? '' : await request.text(),
      }
      calls.push(call)
      return handler(call)
    }),
  )
  return calls
}

const setHint = (name: string | null) => {
  document.cookie = name
    ? `hb_c_hint=${encodeURIComponent(name)}; path=/`
    : 'hb_c_hint=; path=/; max-age=0'
}

afterEach(() => {
  cleanup()
  setHint(null)
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('the hint cookie and the auth store', () => {
  it('reads the hint and nothing else', () => {
    expect(readHint('a=1; hb_c_hint=Rahim; b=2')).toBe('Rahim')
    expect(readHint('hb_c_hint=%E0%A6%AE%E0%A6%BE%E0%A6%9F%E0%A6%BF')).toBe('মাটি')
    expect(readHint('hb_c_hint=; a=1')).toBeNull()
    expect(readHint('xhb_c_hint=1; hb_c_at=SECRET')).toBeNull()
    expect(readHint('')).toBeNull()
  })
  it('tells listeners when the session changes and stops when unsubscribed', () => {
    let cookie = ''
    const store = createAuthStore({ cookie: () => cookie, channel: null, target: null })
    const seen = vi.fn()
    const off = store.subscribe(seen)
    expect(store.isSignedIn()).toBe(false)
    cookie = 'hb_c_hint=Rahim'
    store.notify()
    expect(seen).toHaveBeenCalledTimes(1)
    expect(store.isSignedIn()).toBe(true)
    expect(store.name()).toBe('Rahim')
    off()
    store.notify()
    expect(seen).toHaveBeenCalledTimes(1)
  })
  it('does not call a hint of "-" a name', () => {
    const store = createAuthStore({ cookie: () => 'hb_c_hint=-', channel: null, target: null })
    expect(store.isSignedIn()).toBe(true)
    expect(store.name()).toBeNull()
  })
})

describe('the signed-in api goes through the proxy', () => {
  it('rewrites the path, sends no key, cart token or order token, and keeps the idempotency key', async () => {
    const calls = stubFetch(() => json({ data: cart(1) }))
    const api = createStoreApi({
      apiUrl: 'http://api.test',
      publishableKey: 'pk_test_unit',
      member: { origin: ORIGIN },
    })
    await api.addItem(MEMBER_CART_TOKEN, 'v1', 2)
    await api.getOrder('0b6f1c8e-0000-4000-8000-000000000001', 'ignored-order-token')
    await api.shippingRates(MEMBER_CART_TOKEN, 'Dhaka')
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      `POST ${ORIGIN}/api/store/cart/items`,
      `GET ${ORIGIN}/api/store/orders/0b6f1c8e-0000-4000-8000-000000000001`,
      `GET ${ORIGIN}/api/store/cart/shipping-rates?district=Dhaka`,
    ])
    expect(JSON.parse(calls[0]?.body ?? '')).toEqual({ variantId: 'v1', quantity: 2 })
    for (const c of calls) {
      expect(c.headers.get('x-cart-token')).toBeNull()
      expect(c.headers.get('x-order-token')).toBeNull()
      expect(c.headers.get('x-haatbase-key')).toBeNull()
      expect(c.headers.get('authorization')).toBeNull()
    }
  })
  it('passes the idempotency key on checkout and fetches the invoice from the proxy', async () => {
    const calls = stubFetch((c) =>
      c.url.endsWith('invoice.pdf')
        ? new Response('%PDF')
        : json({ data: { order: { id: 'o' } } }, 201),
    )
    const api = createStoreApi({
      apiUrl: 'http://api.test',
      publishableKey: 'pk_test_unit',
      member: { origin: ORIGIN },
    })
    await api.checkout(MEMBER_CART_TOKEN, 'key-123456', {} as never)
    await api.invoicePdf('0b6f1c8e-0000-4000-8000-000000000001', 'x')
    expect(calls[0]?.url).toBe(`${ORIGIN}/api/store/checkout`)
    expect(calls[0]?.headers.get('idempotency-key')).toBe('key-123456')
    expect(calls[1]?.url).toBe(
      `${ORIGIN}/api/store/orders/0b6f1c8e-0000-4000-8000-000000000001/invoice.pdf`,
    )
  })
  it('reports an expired session once and still throws the error', async () => {
    stubFetch(() => json({ error: { code: 'SESSION_EXPIRED', message: 'x' } }, 401))
    const onExpired = vi.fn()
    const account = createAccountApi({ origin: ORIGIN, onExpired })
    await expect(account.me()).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' })
    expect(onExpired).toHaveBeenCalledTimes(1)
  })
  it('the guest api still goes straight to the API with the cart token', async () => {
    const calls = stubFetch(() => json({ data: cart(1) }))
    const api = createStoreApi({ apiUrl: 'http://api.test', publishableKey: 'pk_test_unit' })
    await api.getCart('GUEST')
    expect(calls[0]?.url).toBe('http://api.test/v1/store/cart')
    expect(calls[0]?.headers.get('x-cart-token')).toBe('GUEST')
    expect(calls[0]?.headers.get('x-haatbase-key')).toBe('pk_test_unit')
  })
  it('the member token store never has a token to keep', () => {
    const guest = createTokenStore(
      'pk_a',
      { getItem: () => null, setItem() {}, removeItem() {} },
      null,
    )
    const member = createMemberTokenStore(guest, MEMBER_CART_TOKEN)
    member.set('abc')
    member.clear()
    expect(member.get()).toBe(MEMBER_CART_TOKEN)
  })
})

describe('guest cart handover on sign-in', () => {
  it('sends the guest token up once, drops it afterwards and tells the tabs', async () => {
    const calls = stubFetch(() =>
      json({
        ok: true,
        customer: { id: 'c', name: 'Rahim' },
        next: '/account',
        cart: { id: 'x', itemCount: 1 },
      }),
    )
    const guestTokens = createTokenStore(
      'pk_h',
      {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
      null,
    )
    const store = new Map<string, string>()
    guestTokens.set('GUEST-CART')
    const auth = createAuthStore({ cookie: () => 'hb_c_hint=Rahim', channel: null, target: null })
    const changed = vi.fn()
    auth.subscribe(changed)
    const client = createSessionClient({ guestTokens, auth })
    const out = await client.signIn(
      { kind: 'login', email: 'r@x.example', password: 'pw' },
      '/account/orders',
    )
    expect(calls[0]?.url).toBe(`${ORIGIN}/api/account/login`)
    expect(JSON.parse(calls[0]?.body ?? '')).toEqual({
      email: 'r@x.example',
      password: 'pw',
      cartToken: 'GUEST-CART',
      next: '/account/orders',
    })
    expect(out.next).toBe('/account')
    expect(guestTokens.get()).toBeNull()
    expect(changed).toHaveBeenCalled()
  })
  it('will not sign in while a guest checkout is unanswered', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const store = new Map<string, string>()
    const guestTokens = createTokenStore(
      'pk_p',
      {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
      null,
    )
    guestTokens.set('GUEST-CART')
    const auth = createAuthStore({ cookie: () => '', channel: null, target: null })
    const client = createSessionClient({ guestTokens, auth, pendingCheckout: () => true })
    await expect(
      client.signIn({ kind: 'login', email: 'a@b.co', password: 'x' }),
    ).rejects.toMatchObject({ code: 'CHECKOUT_PENDING' })
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(guestTokens.get()).toBe('GUEST-CART')
    vi.unstubAllGlobals()
  })
  it('keeps the guest token when the sign-in fails', async () => {
    stubFetch(() => json({ error: { code: 'INVALID_CREDENTIALS', message: 'no' } }, 401))
    const store = new Map<string, string>()
    const guestTokens = createTokenStore(
      'pk_h',
      {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
      null,
    )
    guestTokens.set('GUEST-CART')
    const auth = createAuthStore({ cookie: () => '', channel: null, target: null })
    const client = createSessionClient({ guestTokens, auth })
    await expect(
      client.signIn({ kind: 'login', email: 'a@b.co', password: 'x' }),
    ).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
    expect(guestTokens.get()).toBe('GUEST-CART')
  })
  it('never lets a token into the answer it keeps', async () => {
    stubFetch(() => json({ ok: true, customer: { id: 'c', name: 'R' }, next: '/account' }))
    const auth = createAuthStore({ cookie: () => '', channel: null, target: null })
    const store = new Map<string, string>()
    const guestTokens = createTokenStore(
      'pk_h',
      {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
      null,
    )
    const out = await createSessionClient({ guestTokens, auth }).signIn({
      kind: 'otp/verify',
      phone: '+8801712345678',
      code: '123456',
    })
    expect(JSON.stringify(out)).not.toMatch(/token/i)
  })
})

describe('the cart changes transport with the session', () => {
  function Probe() {
    const { cart: c, status } = useCart()
    const actions = useCartActions()
    const ctx = useCartContext()
    return (
      <div>
        <p data-testid="state">{`${ctx?.signedIn ? 'member' : 'guest'}:${status}:${c?.itemCount ?? 'none'}`}</p>
        <button onClick={() => void actions?.add('v1', 1)}>add</button>
        <button onClick={() => void ctx?.session.signOut()}>out</button>
      </div>
    )
  }

  it('a guest makes no request until adding, then talks to the API directly', async () => {
    const calls = stubFetch((c) =>
      c.url.endsWith('/v1/store/cart') && c.method === 'POST'
        ? json({ data: cart(0), token: 'NEW-GUEST' }, 201)
        : json({ data: cart(1) }, 201),
    )
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    )
    expect(screen.getByTestId('state')).toHaveTextContent('guest:ready:none')
    await new Promise((r) => setTimeout(r, 20))
    expect(calls).toHaveLength(0)
    await userEvent.click(screen.getByText('add'))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('guest:ready:1'))
    expect(calls.every((c) => c.url.startsWith('http://api.test/v1/store/'))).toBe(true)
    expect(calls.find((c) => c.url.endsWith('/cart/items'))?.headers.get('x-cart-token')).toBe(
      'NEW-GUEST',
    )
    expect(Object.values(localStorage).join()).toContain('NEW-GUEST')
  })

  it('a signed-in shopper reads and changes the cart through the proxy, with no token anywhere', async () => {
    setHint('Rahim')
    const calls = stubFetch((c) =>
      json({ data: cart(c.method === 'GET' ? 3 : 4) }, c.method === 'GET' ? 200 : 201),
    )
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('member:ready:3'))
    await userEvent.click(screen.getByText('add'))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('member:ready:4'))
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
      'GET /api/store/cart',
      'POST /api/store/cart/items',
    ])
    expect(calls.every((c) => new URL(c.url).origin === ORIGIN)).toBe(true)
    expect(
      calls.every((c) => !c.headers.get('x-cart-token') && !c.headers.get('x-haatbase-key')),
    ).toBe(true)
    expect(Object.keys(localStorage).filter((k) => k.startsWith('haatbase.cart.'))).toEqual([])
  })

  it('sign-out falls back to an empty guest cart that makes no request', async () => {
    setHint('Rahim')
    const calls = stubFetch((c) => {
      if (c.url.endsWith('/api/account/logout')) {
        setHint(null) // what the handler's Set-Cookie does
        return json({ ok: true })
      }
      return json({ data: cart(3) })
    })
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('member:ready:3'))
    await userEvent.click(screen.getByText('out'))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('guest:ready:none'))
    const before = calls.length
    await new Promise((r) => setTimeout(r, 30))
    expect(calls.length).toBe(before)
    expect(calls.some((c) => c.url.startsWith('http://api.test'))).toBe(false)
  })

  it('an expired session answer switches to the guest cart', async () => {
    setHint('Rahim')
    stubFetch(() => {
      setHint(null) // the handler cleared the cookies with its 401
      return json({ error: { code: 'SESSION_EXPIRED', message: 'x' } }, 401)
    })
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('guest:ready:none'))
  })

  it('another tab signing in is noticed', async () => {
    stubFetch(() => json({ data: cart(2) }))
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    )
    expect(screen.getByTestId('state')).toHaveTextContent('guest')
    setHint('Rahim')
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('member:ready:2'))
  })
})
