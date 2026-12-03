import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY = 'pk_test_unit'
  process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000'
})

import { POST as login } from './login/route'
import { POST as register } from './register/route'
import { POST as logout } from './logout/route'
import { GET as me } from './me/route'
import { GET as storeGet, POST as storePost, DELETE as storeDelete } from '../store/[...path]/route'

const ORIGIN = 'http://localhost:3000'
const ID = '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b'
const customer = {
  id: 'c1',
  name: 'Rahim Uddin',
  email: 'r@x.example',
  phone: null,
  emailVerified: false,
  phoneVerified: false,
  acceptsMarketing: false,
  whatsappOptIn: false,
  locale: null,
  createdAt: '2026-01-01',
}
const authBody = (n = 1) => ({
  accessToken: `ACCESS-${n}`,
  refreshToken: `REFRESH-${n}`,
  expiresIn: 900,
  customer,
  cart: { id: 'cart1', itemCount: 2 },
})

function req(
  path: string,
  init: {
    method?: string
    origin?: string | null
    body?: unknown
    cookies?: Record<string, string>
    headers?: Record<string, string>
  } = {},
) {
  const headers: Record<string, string> = { host: 'localhost:3000', ...init.headers }
  if (init.body !== undefined) headers['content-type'] = 'application/json'
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN
  if (init.cookies)
    headers.cookie = Object.entries(init.cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ')
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? 'POST',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
}
const ok = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
type Route = (url: string, init?: RequestInit) => Response | Promise<Response>
function mockApi(routes: Record<string, Route>) {
  const calls: { url: string; init?: RequestInit; key: string }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = new URL(url)
      const key = `${init?.method ?? 'GET'} ${u.pathname}`
      calls.push({ url, init, key })
      const route = routes[key]
      if (!route) throw new Error(`unexpected call ${key}`)
      return route(url, init)
    }),
  )
  return calls
}
const setCookies = (res: Response) => res.headers.getSetCookie()
const headerOf = (init: RequestInit | undefined, name: string) =>
  new Headers(init?.headers).get(name)

afterEach(() => vi.unstubAllGlobals())

describe('login, register and the guest cart handover', () => {
  it('forwards the cart token as X-Cart-Token, sets httpOnly cookies and returns no token', async () => {
    const calls = mockApi({ 'POST /v1/store/auth/login': () => ok(authBody()) })
    const res = await login(
      req('/api/account/login', {
        body: {
          email: 'r@x.example',
          password: 'pw',
          cartToken: 'GUEST-CART-TOKEN',
          next: '/en/account/orders',
        },
      }),
    )
    expect(res.status).toBe(200)
    expect(headerOf(calls[0]?.init, 'x-cart-token')).toBe('GUEST-CART-TOKEN')
    expect(headerOf(calls[0]?.init, 'x-haatbase-key')).toBe('pk_test_unit')
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      email: 'r@x.example',
      password: 'pw',
    })
    const text = await res.text()
    expect(text).not.toMatch(/ACCESS-1|REFRESH-1/)
    expect(JSON.parse(text)).toMatchObject({
      ok: true,
      next: '/account/orders',
      cart: { itemCount: 2 },
    })
    const cookies = setCookies(res)
    expect(cookies.find((c) => c.startsWith('hb_c_at=ACCESS-1'))).toMatch(/HttpOnly/i)
    expect(cookies.find((c) => c.startsWith('hb_c_rt=REFRESH-1'))).toMatch(/HttpOnly/i)
    const hint = cookies.find((c) => c.startsWith('hb_c_hint='))
    expect(hint).toBeDefined()
    expect(hint).not.toMatch(/HttpOnly/i)
    expect(cookies.every((c) => /SameSite=lax/i.test(c) && /Path=\//.test(c))).toBe(true)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })
  it('sends no cart header when there is no guest cart, and refuses a foreign origin', async () => {
    const calls = mockApi({ 'POST /v1/store/auth/login': () => ok(authBody()) })
    await login(req('/api/account/login', { body: { phone: '+8801712345678', password: 'pw' } }))
    expect(headerOf(calls[0]?.init, 'x-cart-token')).toBeNull()
    const foreign = await login(
      req('/api/account/login', {
        origin: 'https://evil.example',
        body: { email: 'a@b.co', password: 'x' },
      }),
    )
    expect(foreign.status).toBe(403)
    expect(calls).toHaveLength(1)
  })
  it('turns an unsafe next into the account page and passes API errors through', async () => {
    mockApi({
      'POST /v1/store/auth/login': () =>
        ok({ error: { code: 'INVALID_CREDENTIALS', message: 'Wrong' } }, 401),
    })
    const bad = await login(req('/api/account/login', { body: { email: 'a@b.co', password: 'x' } }))
    expect(bad.status).toBe(401)
    expect(setCookies(bad)).toEqual([])
    expect((await bad.json()).error.code).toBe('INVALID_CREDENTIALS')
    mockApi({ 'POST /v1/store/auth/login': () => ok(authBody()) })
    const res = await login(
      req('/api/account/login', {
        body: { email: 'a@b.co', password: 'x', next: '//evil.example' },
      }),
    )
    expect((await res.json()).next).toBe('/account')
  })
  it('register always gives the API a returnUrl on this site', async () => {
    const calls = mockApi({ 'POST /v1/store/auth/register': () => ok(authBody(), 201) })
    const res = await register(
      req('/api/account/register', {
        body: {
          email: 'r@x.example',
          password: 'longenough1',
          name: 'Rahim',
          locale: 'bn',
          cartToken: 'GUEST-CART-TOKEN',
        },
      }),
    )
    expect(res.status).toBe(201)
    expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({
      returnUrl: 'http://localhost:3000/bn/account/verify-email',
    })
    expect(headerOf(calls[0]?.init, 'x-cart-token')).toBe('GUEST-CART-TOKEN')
  })
  it('rejects a body with neither or both of email and phone for login', async () => {
    mockApi({})
    for (const body of [
      { password: 'x' },
      { email: 'a@b.co', phone: '+8801712345678', password: 'x' },
    ]) {
      expect((await login(req('/api/account/login', { body }))).status).toBe(400)
    }
  })
})

describe('logout and me', () => {
  it('clears every cookie and tells the API, even after the access cookie expired', async () => {
    const calls = mockApi({
      'POST /v1/store/auth/refresh': () => ok(authBody(2)),
      'POST /v1/store/auth/logout': () => ok({ ok: true }),
    })
    const res = await logout(req('/api/account/logout', { cookies: { hb_c_rt: 'RT-logout' } }))
    expect(headerOf(calls[1]?.init, 'authorization')).toBe('Bearer ACCESS-2')
    const cleared = setCookies(res).filter((c) => /Max-Age=0/i.test(c))
    expect(cleared.map((c) => c.split('=')[0]).sort()).toEqual(['hb_c_at', 'hb_c_hint', 'hb_c_rt'])
    expect((await res.json()).revoked).toBe(true)
  })
  it('clears the cookies even when the API is down', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('down'))),
    )
    const res = await logout(req('/api/account/logout', { cookies: { hb_c_at: 'A' } }))
    expect(res.status).toBe(200)
    expect(setCookies(res).filter((c) => /Max-Age=0/i.test(c))).toHaveLength(3)
  })
  it('me answers signedIn false without cookies and makes no API call', async () => {
    const calls = mockApi({})
    const res = await me(req('/api/account/me', { method: 'GET', origin: null }))
    expect(await res.json()).toEqual({ signedIn: false })
    expect(calls).toHaveLength(0)
  })
  it('me returns the customer and no token', async () => {
    mockApi({ 'GET /v1/store/me': () => ok({ data: customer }) })
    const res = await me(
      req('/api/account/me', { method: 'GET', origin: null, cookies: { hb_c_at: 'A1' } }),
    )
    const body = await res.json()
    expect(body.signedIn).toBe(true)
    expect(body.customer.name).toBe('Rahim Uddin')
    expect(JSON.stringify(body)).not.toMatch(/A1|createdAt/)
  })
})

describe('the store proxy', () => {
  const ctx = (...path: string[]) => ({ params: Promise.resolve({ path }) })

  it('forwards an allowed call with the bearer token and the publishable key', async () => {
    const calls = mockApi({ 'GET /v1/store/me/orders': () => ok({ data: [] }) })
    const res = await storeGet(
      req('/api/store/me/orders?limit=5&evil=1', {
        method: 'GET',
        origin: null,
        cookies: { hb_c_at: 'A1' },
      }),
      ctx('me', 'orders'),
    )
    expect(res.status).toBe(200)
    expect(calls[0]?.url).toBe('http://localhost:4000/v1/store/me/orders?limit=5')
    expect(headerOf(calls[0]?.init, 'authorization')).toBe('Bearer A1')
    expect(headerOf(calls[0]?.init, 'x-haatbase-key')).toBe('pk_test_unit')
    expect(res.headers.get('cache-control')).toBe('no-store')
  })
  it('passes the idempotency key and gives back Idempotent-Replayed', async () => {
    const calls = mockApi({
      'POST /v1/store/checkout': () =>
        ok({ data: { order: { id: 'o' } } }, 201, { 'Idempotent-Replayed': 'true' }),
    })
    const key = 'b7c6c6a0-0d3e-4b57-9f0e-111111111111'
    const res = await storePost(
      req('/api/store/checkout', {
        cookies: { hb_c_at: 'A1' },
        body: { paymentMethod: 'cod' },
        headers: { 'idempotency-key': key },
      }),
      ctx('checkout'),
    )
    expect(res.status).toBe(201)
    expect(headerOf(calls[0]?.init, 'idempotency-key')).toBe(key)
    expect(res.headers.get('idempotent-replayed')).toBe('true')
  })
  it('sends no body and no content type for a call without one (API_FEEDBACK 34)', async () => {
    const calls = mockApi({ 'POST /v1/store/cart': () => ok({ data: {}, token: null }, 201) })
    await storePost(req('/api/store/cart', { cookies: { hb_c_at: 'A1' }, body: {} }), ctx('cart'))
    expect(calls[0]?.init?.body).toBeUndefined()
    expect(headerOf(calls[0]?.init, 'content-type')).toBeNull()
  })
  it('streams the invoice with its filename', async () => {
    mockApi({
      [`GET /v1/store/orders/${ID}/invoice.pdf`]: () =>
        new Response('%PDF-1.4', {
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': 'attachment; filename="invoice-7.pdf"',
          },
        }),
    })
    const res = await storeGet(
      req(`/api/store/orders/${ID}/invoice.pdf`, {
        method: 'GET',
        origin: null,
        cookies: { hb_c_at: 'A1' },
      }),
      ctx('orders', ID, 'invoice.pdf'),
    )
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('content-disposition')).toContain('invoice-7.pdf')
    expect(await res.text()).toBe('%PDF-1.4')
  })
  it('answers 404 for anything off the list and never calls the API', async () => {
    const calls = mockApi({})
    for (const [url, path] of [
      ['/api/store/auth/login', ['auth', 'login']],
      ['/api/store/products', ['products']],
      ['/api/store/me/%2e%2e/auth/logout', ['me', '..', 'auth', 'logout']],
      ['/api/store/me%2fx', ['me/x']],
      [`/api/store/orders/${ID}/invoice.pdf/x`, ['orders', ID, 'invoice.pdf', 'x']],
    ] as const) {
      const res = await storeGet(
        req(url, { method: 'GET', origin: null, cookies: { hb_c_at: 'A' } }),
        ctx(...path),
      )
      expect(res.status).toBe(404)
    }
    expect(calls).toHaveLength(0)
  })
  it('checks the origin on every write', async () => {
    const calls = mockApi({})
    for (const origin of ['https://evil.example', null]) {
      const res = await storeDelete(
        req(`/api/store/me/addresses/${ID}`, {
          method: 'DELETE',
          origin,
          cookies: { hb_c_at: 'A' },
        }),
        ctx('me', 'addresses', ID),
      )
      expect(res.status).toBe(403)
    }
    expect(calls).toHaveLength(0)
  })
  it('renews a lapsed access token, retries once and sets the new cookies', async () => {
    let first = true
    const calls = mockApi({
      'POST /v1/store/auth/refresh': () => ok(authBody(2)),
      'GET /v1/store/me': (_u, init) => {
        const t = headerOf(init, 'authorization')
        if (first && t === 'Bearer OLD') {
          first = false
          return ok({ error: { code: 'UNAUTHORIZED', message: 'expired' } }, 401)
        }
        return ok({ data: customer })
      },
    })
    const res = await storeGet(
      req('/api/store/me', {
        method: 'GET',
        origin: null,
        cookies: { hb_c_at: 'OLD', hb_c_rt: 'RT-renew' },
      }),
      ctx('me'),
    )
    expect(res.status).toBe(200)
    expect(calls.map((c) => c.key)).toEqual([
      'GET /v1/store/me',
      'POST /v1/store/auth/refresh',
      'GET /v1/store/me',
    ])
    expect(setCookies(res).some((c) => c.startsWith('hb_c_at=ACCESS-2'))).toBe(true)
  })
  it('answers 401 SESSION_EXPIRED and clears the cookies when the session is gone', async () => {
    mockApi({
      'POST /v1/store/auth/refresh': () =>
        ok({ error: { code: 'REFRESH_TOKEN_REUSED', message: 'x' } }, 401),
    })
    const res = await storeGet(
      req('/api/store/me', { method: 'GET', origin: null, cookies: { hb_c_rt: 'RT-gone' } }),
      ctx('me'),
    )
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('SESSION_EXPIRED')
    expect(setCookies(res).filter((c) => /Max-Age=0/i.test(c))).toHaveLength(3)
    // Not signed in at all: the same answer, nothing to call.
    const calls = mockApi({})
    const none = await storeGet(req('/api/store/me', { method: 'GET', origin: null }), ctx('me'))
    expect(none.status).toBe(401)
    expect(calls).toHaveLength(0)
  })
})
