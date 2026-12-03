import { describe, expect, it, vi } from 'vitest'
import {
  clearedCustomerCookies,
  customerCookies,
  hintValue,
  safeCustomerNext,
  type CustomerSession,
} from './customer'
import { hasPathTrick, matchStoreRoute, STORE_RULES } from './customer-allowlist'
import { createRefresher, type RefreshResult } from './refresh'
import { withSessionToken, type SessionKit } from './with-session'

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
}
const session = (n = 1): CustomerSession => ({
  tokens: { accessToken: `A${n}`, refreshToken: `R${n}`, expiresIn: 900 },
  customer,
})
const ID = '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b'

describe('customer cookies', () => {
  it('keeps both tokens httpOnly, site-wide, Lax and Secure in production', () => {
    const [access, refresh, hint] = customerCookies(session(), { secure: true })
    for (const c of [access, refresh]) {
      expect(c?.options).toMatchObject({ httpOnly: true, sameSite: 'lax', secure: true, path: '/' })
    }
    expect(access?.name).toBe('hb_c_at')
    expect(access?.options.maxAge).toBe(900)
    expect(refresh?.options.maxAge).toBe(14 * 24 * 3600)
    // The hint is readable by scripts and holds no token.
    expect(hint?.options.httpOnly).toBe(false)
    expect(hint?.value).toBe('Rahim')
    expect(JSON.stringify(hint)).not.toMatch(/A1|R1/)
  })
  it('does not reuse the staff cookie names or path', () => {
    const names = customerCookies(session()).map((c) => c.name)
    expect(names).toEqual(['hb_c_at', 'hb_c_rt', 'hb_c_hint'])
    expect(names).not.toContain('hb_at')
  })
  it('clears with the same path and flags', () => {
    const cleared = clearedCustomerCookies(false)
    expect(
      cleared.map((c) => [c.name, c.options.maxAge, c.options.path, c.options.httpOnly]),
    ).toEqual([
      ['hb_c_at', 0, '/', true],
      ['hb_c_rt', 0, '/', true],
      ['hb_c_hint', 0, '/', false],
    ])
  })
  it('shortens the hint to a first name and never leaves it empty', () => {
    expect(hintValue('  Ayesha   Siddika ')).toBe('Ayesha')
    expect(hintValue('x'.repeat(80)).length).toBe(24)
    expect(hintValue('')).toBe('-')
    expect(hintValue('মাটি মনি')).toBe('মাটি')
  })
})

describe('safeCustomerNext', () => {
  it.each([
    ['/account/orders', '/account/orders'],
    ['/en/account/orders?x=1', '/account/orders?x=1'],
    ['/bn/checkout', '/checkout'],
    ['/product/diya-set-of-6', '/product/diya-set-of-6'],
  ])('keeps %s', (input, out) => expect(safeCustomerNext(input)).toBe(out))

  it.each([
    undefined,
    '',
    42,
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/en/../admin',
    '/api/account/logout',
    '/en/api/store/me',
    '/admin/login',
    '/account/login',
    '/en/account/register',
    '/account%2f%2fevil',
    'javascript:alert(1)',
  ])('falls back for %j', (input) => expect(safeCustomerNext(input)).toBe('/account'))
})

describe('proxy allow-list', () => {
  it('lists each call once', () => {
    const keys = STORE_RULES.map((r) => `${r.method} ${r.parts.join('/')}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
  it('allows the calls the account, cart and checkout use', () => {
    expect(matchStoreRoute('GET', ['me'])?.upstream).toBe('/v1/store/me')
    expect(matchStoreRoute('PATCH', ['me', 'addresses', ID])?.upstream).toBe(
      `/v1/store/me/addresses/${ID}`,
    )
    expect(matchStoreRoute('POST', ['cart'])).toMatchObject({ body: false })
    expect(matchStoreRoute('POST', ['checkout'])).toMatchObject({ body: true, idempotent: true })
    expect(matchStoreRoute('GET', ['orders', ID, 'invoice.pdf'])).toMatchObject({ stream: true })
    expect(matchStoreRoute('POST', ['orders', ID, 'confirm', 'resend'])).not.toBeNull()
    expect(matchStoreRoute('delete', ['me', 'wishlist', ID])).not.toBeNull()
  })
  it('passes only the listed query parameters', () => {
    const q = new URLSearchParams('limit=20&cursor=abc_-&secret=1&x=%0a')
    expect(matchStoreRoute('GET', ['me', 'orders'], q)?.upstream).toBe(
      '/v1/store/me/orders?limit=20&cursor=abc_-',
    )
    expect(
      matchStoreRoute('GET', ['me', 'orders'], new URLSearchParams('limit=-1; drop'))?.upstream,
    ).toBe('/v1/store/me/orders')
    expect(
      matchStoreRoute('GET', ['cart', 'shipping-rates'], new URLSearchParams('district=Dhaka'))
        ?.upstream,
    ).toBe('/v1/store/cart/shipping-rates?district=Dhaka')
  })
  it.each([
    ['GET', ['auth', 'login']],
    ['POST', ['auth', 'login']],
    ['GET', ['orders', 'track']],
    ['GET', ['products']],
    ['GET', ['info']],
    ['PUT', ['me']],
    ['DELETE', ['me']],
    ['DELETE', ['cart']],
    ['POST', ['me', 'orders']],
    ['GET', ['me', 'addresses', 'not-a-uuid']],
    ['GET', ['me', 'addresses', '..']],
    ['GET', ['me', '..', 'me']],
    ['GET', ['me', '.']],
    ['GET', ['me', 'addresses', `${ID}`, 'extra']],
    ['GET', ['orders', ID, 'invoice.pdf', 'x']],
    ['GET', ['orders', `${ID}/confirm`]],
    ['GET', ['orders', `${ID}%2f..`, 'invoice.pdf']],
    ['GET', ['me/addresses']],
    ['GET', ['me', 'addresses\\x']],
    ['GET', ['']],
    ['GET', []],
    ['GET', ['cart', 'items']],
    ['GET', ['ME']],
    ['GET', ['me', 'orders', ID, 'x', 'y']],
  ] as const)('rejects %s %j', (method, segments) =>
    expect(matchStoreRoute(method, [...segments])).toBeNull(),
  )

  it.each([
    '/api/store/me/%2e%2e/x',
    '/api/store/me%2faddresses',
    '/api/store/me/..%2fauth',
    '/api/store/me/../auth/login',
    '/api/store//me',
    '/api/store/me/./x',
    '/api/store/me\\x',
    '/api/store/me/%5cx',
  ])('flags the raw path %s', (p) => expect(hasPathTrick(p)).toBe(true))
  it('does not flag a plain path', () =>
    expect(hasPathTrick(`/api/store/orders/${ID}/invoice.pdf`)).toBe(false))
})

describe('the token runner with the customer kit', () => {
  const kit = (refresh: SessionKit<CustomerSession>['refresh']): SessionKit<CustomerSession> => ({
    refresh,
    cookiesFor: (s) => customerCookies(s),
    cleared: () => clearedCustomerCookies(),
  })

  it('uses the access cookie as it is', async () => {
    const refresh = vi.fn()
    const call = vi.fn(async () => ({ status: 200 }))
    const out = await withSessionToken({ accessToken: 'A', refreshToken: 'R' }, call, kit(refresh))
    expect(out).toMatchObject({ kind: 'done', cookies: [] })
    expect(call).toHaveBeenCalledWith('A')
    expect(refresh).not.toHaveBeenCalled()
  })
  it('renews once when the access token is missing and sets customer cookies', async () => {
    const refresh = vi.fn(async (): Promise<RefreshResult<CustomerSession>> => ({
      kind: 'ok',
      session: session(2),
    }))
    const call = vi.fn(async () => ({ status: 200 }))
    const out = await withSessionToken({ refreshToken: 'R1' }, call, kit(refresh))
    expect(call).toHaveBeenCalledWith('A2')
    expect(out.kind === 'done' && out.cookies.map((c) => c.name)).toEqual([
      'hb_c_at',
      'hb_c_rt',
      'hb_c_hint',
    ])
  })
  it('renews and retries after a 401, and signs out when it is still 401', async () => {
    const refresh = vi.fn(async (): Promise<RefreshResult<CustomerSession>> => ({
      kind: 'ok',
      session: session(2),
    }))
    const call = vi.fn(async (t: string) => ({ status: t === 'A2' ? 200 : 401 }))
    const ok = await withSessionToken({ accessToken: 'A1', refreshToken: 'R1' }, call, kit(refresh))
    expect(ok.kind).toBe('done')
    const never = vi.fn(async () => ({ status: 401 }))
    const out = await withSessionToken({ accessToken: 'A', refreshToken: 'R' }, never, kit(refresh))
    expect(out).toMatchObject({ kind: 'signed_out' })
    expect(out.kind === 'signed_out' && out.cookies.map((c) => c.options.maxAge)).toEqual([0, 0, 0])
  })
  it('clears the cookies when the refresh token is refused or missing, keeps them when the API is down', async () => {
    const call = vi.fn(async () => ({ status: 200 }))
    const refused = kit(async () => ({ kind: 'rejected', status: 401 }))
    expect(await withSessionToken({ refreshToken: 'R' }, call, refused)).toMatchObject({
      kind: 'signed_out',
    })
    expect(await withSessionToken({}, call, refused)).toMatchObject({ kind: 'signed_out' })
    const down = kit(async () => ({ kind: 'unavailable', status: 503, retryAfter: 4 }))
    expect(await withSessionToken({ refreshToken: 'R' }, call, down)).toEqual({
      kind: 'unavailable',
      retryAfter: 4,
    })
    expect(call).not.toHaveBeenCalled()
  })
  it('shares one refresh between parallel calls (the API revokes a reused token)', async () => {
    let n = 0
    const refresh = createRefresher<CustomerSession>(async () => {
      n++
      await new Promise((r) => setTimeout(r, 5))
      return { kind: 'ok', session: session(2) }
    })
    const call = vi.fn(async () => ({ status: 200 }))
    await Promise.all([
      withSessionToken({ refreshToken: 'R1' }, call, kit(refresh)),
      withSessionToken({ refreshToken: 'R1' }, call, kit(refresh)),
      withSessionToken({ refreshToken: 'R1' }, call, kit(refresh)),
    ])
    // A late request that still carries the old cookie gets the cached new pair.
    await withSessionToken({ refreshToken: 'R1' }, call, kit(refresh))
    expect(n).toBe(1)
  })
})
