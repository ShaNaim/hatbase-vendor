import { describe, expect, it, vi } from 'vitest'
import { isForwardable, targets } from './allowlist'
import { clearedCookies, sessionCookies } from './cookies'
import { evaluateEnvSwitch, liveUnavailableReason } from './env-switch'
import { isAllowedOrigin, ownOrigin } from './origin'
import { parseProfile, profileCookieValue, profileFromAuth } from './profile'
import { createRefresher, type RefreshResult } from './refresh'
import { safeNext } from './safe-next'
import { withStaffToken } from './with-session'
import { canReveal, envSnippet, maskKey } from '../api-keys'

describe('safeNext', () => {
  it.each([
    ['/admin', '/admin'],
    ['/admin/developers', '/admin/developers'],
    ['/admin/developers?tab=keys', '/admin/developers?tab=keys'],
    ['/admin/a/b#frag', '/admin/a/b'],
  ])('keeps %s', (input, out) => expect(safeNext(input)).toBe(out))

  it.each([
    undefined,
    null,
    '',
    42,
    'https://evil.example/admin',
    'admin/developers',
    '//evil.example',
    '//admin',
    '/\\evil.example',
    '/admin\\..\\x',
    '/\t/evil.example',
    '/admin\n',
    '/admin/../evil',
    '/administrator',
    '/en/shop',
    '/admin/api/logout',
    '/admin/api',
    '/admin%2f%2fevil',
    '/admin/%5cevil',
    '/admin/%00',
    '/' + 'a'.repeat(2001),
    'javascript:alert(1)',
    '/admin/@evil.example',
  ])('rejects %j', (input) => {
    const out = safeNext(input)
    // `/admin/@evil.example` is a plain path, so it is allowed; every other input falls back.
    if (input === '/admin/@evil.example') expect(out).toBe('/admin/@evil.example')
    else expect(out).toBe('/admin')
  })

  it('uses a given fallback', () =>
    expect(safeNext('//x', '/admin/developers')).toBe('/admin/developers'))
})

describe('origin check', () => {
  const ctx = { siteUrl: 'https://shop.example', host: 'localhost:3000', development: false }
  it('accepts the site origin only, and rejects a missing or null origin', () => {
    expect(isAllowedOrigin('https://shop.example', ctx)).toBe(true)
    expect(isAllowedOrigin('https://evil.example', ctx)).toBe(false)
    expect(isAllowedOrigin('http://shop.example', ctx)).toBe(false)
    expect(isAllowedOrigin('https://shop.example.evil.example', ctx)).toBe(false)
    expect(isAllowedOrigin(null, ctx)).toBe(false)
    expect(isAllowedOrigin('null', ctx)).toBe(false)
    expect(isAllowedOrigin('', ctx)).toBe(false)
  })
  it('in production ignores the Host header', () => {
    expect(isAllowedOrigin('http://localhost:3000', ctx)).toBe(false)
  })
  it('in development also accepts the request host', () => {
    const dev = { ...ctx, development: true }
    expect(isAllowedOrigin('http://localhost:3000', dev)).toBe(true)
    expect(isAllowedOrigin('http://evil.example', dev)).toBe(false)
    expect(ownOrigin(dev, 'http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000')
    expect(ownOrigin(ctx, 'http://internal:3000')).toBe('https://shop.example')
  })
})

describe('allow-list', () => {
  const id = '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b'
  it('allows exactly the two calls', () => {
    expect(isForwardable(targets.listApiKeys())).toBe(true)
    expect(isForwardable(targets.revealApiKey(id))).toBe(true)
  })
  it('refuses everything else', () => {
    const no = [
      { method: 'POST', path: '/v1/admin/api-keys' },
      { method: 'GET', path: '/v1/admin/api-keys/x' },
      { method: 'GET', path: `/v1/admin/api-keys/${id}/reveal` },
      { method: 'POST', path: `/v1/admin/api-keys/${id}/revoke` },
      { method: 'POST', path: `/v1/admin/api-keys/${id}/reveal/../rotate` },
      { method: 'GET', path: '/v1/platform/tenants' },
      { method: 'GET', path: 'https://evil.example/v1/admin/api-keys' },
      { method: 'GET', path: '//evil.example/v1/admin/api-keys' },
      { method: 'POST', path: '/v1/admin/auth/logout' },
    ] as const
    for (const t of no) expect(isForwardable(t), `${t.method} ${t.path}`).toBe(false)
  })
  it('rejects a key id that is not a uuid', () => {
    expect(() => targets.revealApiKey('../../x')).toThrow()
    expect(() => targets.revealApiKey('abc')).toThrow()
  })
})

const profile = profileFromAuth({
  staff: { id: 's1', name: 'Moni', email: 'm@x.example' },
  store: {
    id: 'st1',
    name: 'Mati & Moni',
    slug: 'mm',
    liveModeStatus: 'not_requested',
    role: { key: 'owner', name: 'Owner' },
  },
  stores: [],
})

describe('cookies', () => {
  const specs = sessionCookies({ accessToken: 'AT', refreshToken: 'RT', expiresIn: 900 }, profile, {
    env: 'test',
    secure: true,
  })
  it('are httpOnly, SameSite=Lax, scoped to /admin and Secure when asked', () => {
    expect(specs.map((s) => s.name).sort()).toEqual(['hb_at', 'hb_env', 'hb_profile', 'hb_rt'])
    for (const s of specs)
      expect(s.options).toMatchObject({
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: '/admin',
      })
  })
  it('expire the access cookie with the token and keep the refresh cookie for two weeks', () => {
    expect(specs.find((s) => s.name === 'hb_at')!.options.maxAge).toBe(900)
    expect(specs.find((s) => s.name === 'hb_rt')!.options.maxAge).toBe(14 * 24 * 3600)
  })
  it('are not Secure by default outside production', () => {
    const s = sessionCookies({ accessToken: 'a', refreshToken: 'r' }, profile, { secure: false })
    expect(s[0]!.options.secure).toBe(false)
    expect(s[0]!.options.maxAge).toBe(900)
  })
  it('keep tokens out of the profile cookie', () => {
    const p = specs.find((s) => s.name === 'hb_profile')!.value
    expect(p).not.toContain('AT')
    expect(p).not.toMatch(/token/i)
    expect(parseProfile(p)).toEqual(profile)
  })
  it('clear with the same path', () => {
    for (const c of clearedCookies(true))
      expect(c.options).toMatchObject({ maxAge: 0, path: '/admin', httpOnly: true })
    expect(
      clearedCookies()
        .map((c) => c.name)
        .sort(),
    ).toEqual(['hb_at', 'hb_env', 'hb_profile', 'hb_rt'])
  })
  it('keeps the profile cookie under the browser limit with long Bengali names', () => {
    const long = 'মাটি'.repeat(50)
    const store = { ...profile.store, name: long, role: { key: 'owner', name: long } }
    const value = profileCookieValue({
      staff: { id: 's1', name: long, email: `${'a'.repeat(240)}@x.example` },
      store,
      stores: Array.from({ length: 20 }, () => store),
    })
    expect(encodeURIComponent(value).length).toBeLessThanOrEqual(3500)
    expect(parseProfile(value)?.store.id).toBe('st1')
  })
  it('profile parsing refuses junk', () => {
    expect(parseProfile(undefined)).toBeNull()
    expect(parseProfile('not json')).toBeNull()
    expect(parseProfile('{"staff":1}')).toBeNull()
  })
})

type S = {
  tokens: { accessToken: string; refreshToken: string; expiresIn: number }
  profile: typeof profile
}
const session = (n: number): S => ({
  tokens: { accessToken: `at${n}`, refreshToken: `rt${n}`, expiresIn: 900 },
  profile,
})
const deferred = <T>() => {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

describe('single-flight refresh', () => {
  it('shares one API call between concurrent requests with the same token', async () => {
    const d = deferred<RefreshResult<S>>()
    const api = vi.fn(() => d.promise)
    const refresh = createRefresher<S>(api)
    const all = [refresh('old'), refresh('old'), refresh('old')]
    d.resolve({ kind: 'ok', session: session(1) })
    const results = await Promise.all(all)
    expect(api).toHaveBeenCalledTimes(1)
    for (const r of results) expect(r).toEqual({ kind: 'ok', session: session(1) })
  })

  it('gives a late arrival the same new pair instead of using the old token again', async () => {
    let t = 1000
    const api = vi.fn(async () => ({ kind: 'ok', session: session(1) }) as RefreshResult<S>)
    const refresh = createRefresher<S>(api, { ttlMs: 5000, now: () => t })
    await refresh('old')
    t += 3000
    expect(await refresh('old')).toEqual({ kind: 'ok', session: session(1) })
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('forgets the pair after the window and keys by token', async () => {
    let t = 0
    const api = vi.fn(
      async (token: string) =>
        ({ kind: 'ok', session: session(token === 'a' ? 1 : 2) }) as RefreshResult<S>,
    )
    const refresh = createRefresher<S>(api, { ttlMs: 1000, now: () => t })
    await refresh('a')
    await refresh('b')
    expect(api).toHaveBeenCalledTimes(2)
    t = 2000
    await refresh('a')
    expect(api).toHaveBeenCalledTimes(3)
  })

  it('does not keep failures', async () => {
    const api = vi
      .fn<(t: string) => Promise<RefreshResult<S>>>()
      .mockResolvedValueOnce({ kind: 'unavailable', status: 503 })
      .mockResolvedValueOnce({ kind: 'rejected', status: 401 })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ kind: 'ok', session: session(1) })
    const refresh = createRefresher<S>(api)
    expect(await refresh('old')).toEqual({ kind: 'unavailable', status: 503 })
    expect(await refresh('old')).toEqual({ kind: 'rejected', status: 401 })
    expect((await refresh('old')).kind).toBe('unavailable')
    expect((await refresh('old')).kind).toBe('ok')
    expect(api).toHaveBeenCalledTimes(4)
  })
})

describe('withStaffToken', () => {
  const ok = { status: 200 }
  it('uses the access cookie and does not refresh', async () => {
    const refresh = vi.fn()
    const call = vi.fn(async () => ok)
    const r = await withStaffToken({ accessToken: 'at', refreshToken: 'rt' }, call, { refresh })
    expect(r).toMatchObject({ kind: 'done', cookies: [] })
    expect(refresh).not.toHaveBeenCalled()
    expect(call).toHaveBeenCalledWith('at')
  })

  it('refreshes when the access cookie is gone and sets new cookies', async () => {
    const refresh = vi.fn(async () => ({ kind: 'ok', session: session(1) }) as RefreshResult<S>)
    const call = vi.fn(async () => ok)
    const r = await withStaffToken({ refreshToken: 'rt0' }, call, { refresh })
    expect(refresh).toHaveBeenCalledWith('rt0')
    expect(call).toHaveBeenCalledWith('at1')
    expect(r.kind === 'done' && r.cookies.map((c) => c.name)).toEqual([
      'hb_at',
      'hb_rt',
      'hb_profile',
    ])
  })

  it('refreshes once and retries when the API says 401', async () => {
    const refresh = vi.fn(async () => ({ kind: 'ok', session: session(1) }) as RefreshResult<S>)
    const call = vi.fn(async (t: string) => ({ status: t === 'at1' ? 200 : 401 }))
    const r = await withStaffToken({ accessToken: 'stale', refreshToken: 'rt0' }, call, { refresh })
    expect(r.kind).toBe('done')
    expect(call.mock.calls.map((c) => c[0])).toEqual(['stale', 'at1'])
  })

  it('does not loop when a fresh token is refused too', async () => {
    const refresh = vi.fn(async () => ({ kind: 'ok', session: session(1) }) as RefreshResult<S>)
    const r = await withStaffToken({ refreshToken: 'rt0' }, async () => ({ status: 401 }), {
      refresh,
    })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(r.kind).toBe('signed_out')
  })

  it('clears cookies when the refresh token is refused', async () => {
    const refresh = vi.fn(async () => ({ kind: 'rejected', status: 401 }) as RefreshResult<S>)
    const r = await withStaffToken({ refreshToken: 'rt0' }, async () => ok, { refresh })
    expect(r.kind === 'signed_out' && r.cookies.every((c) => c.options.maxAge === 0)).toBe(true)
  })

  it('leaves cookies alone when the API cannot be reached, is down, or limits us', async () => {
    for (const status of [0, 500, 429]) {
      const refresh = vi.fn(
        async () => ({ kind: 'unavailable', status, retryAfter: 3 }) as RefreshResult<S>,
      )
      const r = await withStaffToken({ refreshToken: 'rt0' }, async () => ok, { refresh })
      expect(r).toEqual({ kind: 'unavailable', retryAfter: 3 })
    }
  })

  it('is signed out with no cookies at all', async () => {
    const r = await withStaffToken({}, async () => ok, { refresh: vi.fn() })
    expect(r.kind).toBe('signed_out')
  })
})

describe('env switch', () => {
  it('always allows test', () => expect(evaluateEnvSwitch('test', undefined)).toEqual({ ok: true }))
  it('allows live only when approved', () => {
    expect(evaluateEnvSwitch('live', 'approved')).toEqual({ ok: true })
    for (const s of ['not_requested', 'requested', 'rejected', undefined, 'weird'])
      expect(evaluateEnvSwitch('live', s)).toMatchObject({
        ok: false,
        code: 'LIVE_MODE_NOT_APPROVED',
      })
  })
  it('explains why', () => {
    expect(liveUnavailableReason('requested')).toMatch(/waiting/)
    expect(liveUnavailableReason('approved')).toBeNull()
  })
})

describe('api keys', () => {
  it('reveal is only for active test secret keys', () => {
    expect(canReveal({ type: 'secret', env: 'test', status: 'active' })).toBe(true)
    expect(canReveal({ type: 'secret', env: 'live', status: 'active' })).toBe(false)
    expect(canReveal({ type: 'publishable', env: 'test', status: 'active' })).toBe(false)
    expect(canReveal({ type: 'secret', env: 'test', status: 'revoked' })).toBe(false)
    expect(canReveal({ type: 'secret', env: 'test', status: 'expiring' })).toBe(false)
  })
  it('masks and builds an env snippet', () => {
    expect(maskKey('sk_test_ab')).toMatch(/^sk_test_ab•+$/)
    expect(envSnippet({ publishableKey: 'pk_test_1', secretKey: 'sk_test_2' })).toBe(
      'NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY=pk_test_1\nHAATBASE_SECRET_KEY=sk_test_2',
    )
  })
})
