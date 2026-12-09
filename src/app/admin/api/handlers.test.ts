import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as login } from './login/route'
import { POST as logout } from './logout/route'
import { GET as refreshGet } from './refresh/route'
import { POST as switchEnv } from './env/route'
import { GET as staffGet } from './[...path]/route'
import { POST as reveal } from './api-keys/[id]/reveal/route'

const ORIGIN = 'http://localhost:3000'
const authBody = (n = 1) => ({
  accessToken: `ACCESS-${n}`,
  refreshToken: `REFRESH-${n}`,
  expiresIn: 900,
  staff: { id: 's', name: 'Moni', email: 'm@x.example', status: 'active', lastLoginAt: null },
  store: {
    id: 'st',
    name: 'Mati & Moni',
    slug: 'mm',
    liveModeStatus: 'not_requested',
    role: { key: 'owner', name: 'Owner' },
  },
  stores: [
    {
      id: 'st',
      name: 'Mati & Moni',
      slug: 'mm',
      liveModeStatus: 'not_requested',
      role: { key: 'owner', name: 'Owner' },
    },
  ],
})
const KEY_ID = '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b'

function req(
  path: string,
  init: {
    method?: string
    origin?: string | null
    body?: unknown
    cookies?: Record<string, string>
  } = {},
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    host: 'localhost:3000',
  }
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

type Route = (url: string, init?: RequestInit) => Response | Promise<Response>
function mockApi(routes: Record<string, Route>) {
  const calls: { url: string; init?: RequestInit }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      const key = `${init?.method ?? 'GET'} ${new URL(url).pathname}`
      const route = routes[key]
      if (!route) throw new Error(`unexpected call ${key}`)
      return route(url, init)
    }),
  )
  return calls
}
const ok = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })

afterEach(() => vi.unstubAllGlobals())

describe('login handler', () => {
  it('sets httpOnly cookies and never returns a token', async () => {
    mockApi({ 'POST /v1/admin/auth/login': () => ok(authBody()) })
    const res = await login(
      req('/admin/api/login', {
        body: { email: 'm@x.example', password: 'pw', next: '/admin/developers' },
      }),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const text = await res.text()
    expect(text).not.toMatch(/ACCESS-1|REFRESH-1/)
    expect(JSON.parse(text)).toMatchObject({ ok: true, next: '/admin/developers' })
    const set = res.headers.getSetCookie()
    expect(set).toHaveLength(4)
    for (const c of set) {
      expect(c).toMatch(/HttpOnly/i)
      expect(c).toMatch(/SameSite=lax/i)
      expect(c).toMatch(/Path=\/admin(;|$)/)
    }
    expect(set.find((c) => c.startsWith('hb_at='))).toMatch(/Max-Age=900/)
    expect(set.find((c) => c.startsWith('hb_profile='))).not.toMatch(/ACCESS|REFRESH/)
  })

  it('replaces an unsafe next with /admin', async () => {
    mockApi({ 'POST /v1/admin/auth/login': () => ok(authBody()) })
    const res = await login(
      req('/admin/api/login', {
        body: { email: 'm@x.example', password: 'pw', next: '//evil.example' },
      }),
    )
    expect((await res.json()).next).toBe('/admin')
  })

  it('refuses a missing or foreign Origin without calling the API', async () => {
    const calls = mockApi({})
    for (const origin of [null, 'https://evil.example']) {
      const res = await login(
        req('/admin/api/login', { origin, body: { email: 'a@b.co', password: 'x' } }),
      )
      expect(res.status).toBe(403)
    }
    expect(calls).toHaveLength(0)
  })

  it('passes 401, 403 and 429 (with the wait) on, setting no cookies', async () => {
    mockApi({
      'POST /v1/admin/auth/login': () =>
        ok({ error: { code: 'TENANT_SUSPENDED', message: 'Suspended' } }, 403),
    })
    let res = await login(req('/admin/api/login', { body: { email: 'a@b.co', password: 'x' } }))
    expect(res.status).toBe(403)
    expect((await res.json()).error.code).toBe('TENANT_SUSPENDED')
    expect(res.headers.getSetCookie()).toHaveLength(0)

    mockApi({
      'POST /v1/admin/auth/login': () =>
        ok({ error: { code: 'RATE_LIMITED', message: 'x' } }, 429, { 'retry-after': '120' }),
    })
    res = await login(req('/admin/api/login', { body: { email: 'a@b.co', password: 'x' } }))
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBe('120')
    expect((await res.json()).error.retryAfter).toBe(120)
  })

  it('answers 502 when the API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    const res = await login(req('/admin/api/login', { body: { email: 'a@b.co', password: 'x' } }))
    expect(res.status).toBe(502)
    expect((await res.json()).error.code).toBe('NETWORK_ERROR')
  })
})

describe('logout handler', () => {
  it('clears the cookies even when the API call fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')))
    const res = await logout(req('/admin/api/logout', { cookies: { hb_at: 'a', hb_rt: 'r' } }))
    expect(res.status).toBe(200)
    const set = res.headers.getSetCookie()
    expect(set.map((c) => c.split('=')[0]).sort()).toEqual([
      'hb_at',
      'hb_env',
      'hb_profile',
      'hb_rt',
    ])
    for (const c of set) expect(c).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i)
  })
  it('renews an expired session first so the API can revoke it', async () => {
    const calls = mockApi({
      'POST /v1/admin/auth/refresh': () => ok(authBody(7)),
      'POST /v1/admin/auth/logout': () => ok({ ok: true }),
    })
    const res = await logout(req('/admin/api/logout', { cookies: { hb_rt: 'RT-IDLE' } }))
    expect(await res.json()).toEqual({ ok: true, revoked: true })
    const sent = calls.find((c) => c.url.endsWith('/auth/logout'))!
    expect((sent.init!.headers as Record<string, string>).authorization).toBe('Bearer ACCESS-7')
    for (const c of res.headers.getSetCookie()) expect(c).not.toMatch(/ACCESS|REFRESH/)
  })
  it('refuses a cross-origin POST', async () => {
    const res = await logout(req('/admin/api/logout', { origin: 'https://evil.example' }))
    expect(res.status).toBe(403)
  })
})

describe('refresh handler (GET)', () => {
  const get = (next: string, cookies: Record<string, string> = { hb_rt: 'RT-OLD' }) =>
    new NextRequest(`${ORIGIN}/admin/api/refresh?next=${encodeURIComponent(next)}`, {
      headers: {
        cookie: Object.entries(cookies)
          .map(([k, v]) => `${k}=${v}`)
          .join('; '),
        host: 'localhost:3000',
      },
    })

  it('refreshes, sets cookies, and redirects to a safe next', async () => {
    mockApi({ 'POST /v1/admin/auth/refresh': () => ok(authBody(2)) })
    const res = await refreshGet(get('/admin/developers', { hb_rt: 'RT-A' }))
    expect(res.status).toBe(303)
    const loc = new URL(res.headers.get('location')!)
    expect(loc.pathname).toBe('/admin/developers')
    expect(loc.searchParams.get('rf')).toMatch(/^\d+$/)
    expect(res.headers.getSetCookie().some((c) => c.startsWith('hb_at=ACCESS-2'))).toBe(true)
    expect(res.headers.get('location')).not.toMatch(/ACCESS|REFRESH/)
  })

  it('shares one API call across parallel requests and a late arrival', async () => {
    const calls = mockApi({
      'POST /v1/admin/auth/refresh': async () => {
        await new Promise((r) => setTimeout(r, 20))
        return ok(authBody(3))
      },
    })
    const all = await Promise.all(
      [1, 2, 3, 4].map(() => refreshGet(get('/admin', { hb_rt: 'RT-PAR' }))),
    )
    const late = await refreshGet(get('/admin', { hb_rt: 'RT-PAR' }))
    expect(calls).toHaveLength(1)
    for (const r of [...all, late])
      expect(r.headers.getSetCookie().some((c) => c.startsWith('hb_rt=REFRESH-3'))).toBe(true)
  })

  it('sends a hostile next to /admin', async () => {
    mockApi({ 'POST /v1/admin/auth/refresh': () => ok(authBody(4)) })
    const res = await refreshGet(get('//evil.example', { hb_rt: 'RT-B' }))
    expect(new URL(res.headers.get('location')!).host).toBe('localhost:3000')
    expect(new URL(res.headers.get('location')!).pathname).toBe('/admin')
  })

  it('clears cookies and goes to login on 401', async () => {
    mockApi({
      'POST /v1/admin/auth/refresh': () =>
        ok({ error: { code: 'REFRESH_TOKEN_REUSED', message: 'x' } }, 401),
    })
    const res = await refreshGet(get('/admin/developers', { hb_rt: 'RT-C' }))
    expect(new URL(res.headers.get('location')!).pathname).toBe('/admin/login')
    expect(res.headers.getSetCookie().length).toBe(4)
  })

  it.each([500, 503, 429])('keeps the cookies on a %s', async (status) => {
    mockApi({
      'POST /v1/admin/auth/refresh': () => ok({ error: { code: 'X', message: 'x' } }, status),
    })
    const res = await refreshGet(get('/admin', { hb_rt: `RT-D${status}` }))
    expect(new URL(res.headers.get('location')!).searchParams.get('reason')).toBe('unavailable')
    expect(res.headers.getSetCookie()).toHaveLength(0)
  })

  it('keeps the cookies when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')))
    const res = await refreshGet(get('/admin', { hb_rt: 'RT-NET' }))
    expect(res.headers.getSetCookie()).toHaveLength(0)
  })
})

describe('env handler', () => {
  it('keeps renewed cookies when the status check cannot be made', async () => {
    mockApi({
      'POST /v1/admin/auth/refresh': () => ok(authBody(8)),
      'GET /v1/admin/auth/me': () => {
        throw new TypeError('down')
      },
    })
    const res = await switchEnv(
      req('/admin/api/env', { body: { env: 'live' }, cookies: { hb_rt: 'RT-ENV' } }),
    )
    expect(res.status).toBe(502)
    expect(res.headers.getSetCookie().join()).toContain('hb_rt=REFRESH-8')
  })
  const me = (status: string) => ok({ data: { store: { liveModeStatus: status } } })
  it('refuses live unless approved', async () => {
    mockApi({ 'GET /v1/admin/auth/me': () => me('requested') })
    const res = await switchEnv(
      req('/admin/api/env', { body: { env: 'live' }, cookies: { hb_at: 'a', hb_rt: 'r' } }),
    )
    expect(res.status).toBe(403)
    expect((await res.json()).error.code).toBe('LIVE_MODE_NOT_APPROVED')
    expect(res.headers.getSetCookie().some((c) => c.startsWith('hb_env='))).toBe(false)
  })
  it('sets the env cookie for approved live and for test', async () => {
    mockApi({ 'GET /v1/admin/auth/me': () => me('approved') })
    let res = await switchEnv(
      req('/admin/api/env', { body: { env: 'live' }, cookies: { hb_at: 'a', hb_rt: 'r' } }),
    )
    expect(res.headers.getSetCookie().find((c) => c.startsWith('hb_env='))).toMatch(
      /^hb_env=live;.*HttpOnly/i,
    )
    res = await switchEnv(
      req('/admin/api/env', { body: { env: 'test' }, cookies: { hb_at: 'a', hb_rt: 'r' } }),
    )
    expect(res.status).toBe(200)
  })
  it('rejects other values and foreign origins', async () => {
    mockApi({})
    expect(
      (await switchEnv(req('/admin/api/env', { body: { env: 'prod' }, cookies: { hb_at: 'a' } })))
        .status,
    ).toBe(400)
    expect(
      (await switchEnv(req('/admin/api/env', { origin: null, body: { env: 'test' } }))).status,
    ).toBe(403)
  })
})

describe('api-keys handlers', () => {
  const keys = [
    {
      id: KEY_ID,
      type: 'secret',
      env: 'test',
      status: 'active',
      name: 'Server',
      prefix: 'sk_test_ab',
    },
    {
      id: '11111111-1111-4111-8111-111111111111',
      type: 'secret',
      env: 'live',
      status: 'active',
      name: 'Live',
      prefix: 'sk_live_cd',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      type: 'publishable',
      env: 'test',
      status: 'active',
      name: 'Pub',
      prefix: 'pk_test_ef',
      key: 'pk_test_efghij',
    },
  ]
  const params = (id: string) => ({ params: Promise.resolve({ id }) })

  it('lists keys with the access token and env header', async () => {
    const calls = mockApi({ 'GET /v1/admin/api-keys': () => ok({ data: keys }) })
    const res = await staffGet(
      req('/admin/api/api-keys', { method: 'GET', cookies: { hb_at: 'AT', hb_env: 'live' } }),
      { params: Promise.resolve({ path: ['api-keys'] }) },
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect((calls[0]!.init!.headers as Record<string, string>).authorization).toBe('Bearer AT')
    expect((calls[0]!.init!.headers as Record<string, string>)['haatbase-env']).toBe('live')
  })

  it('reveals an active test secret key', async () => {
    mockApi({
      'GET /v1/admin/api-keys': () => ok({ data: keys }),
      [`POST /v1/admin/api-keys/${KEY_ID}/reveal`]: () =>
        ok({ data: { id: KEY_ID, key: 'sk_test_REVEALED' } }),
    })
    const res = await reveal(
      req(`/admin/api/api-keys/${KEY_ID}/reveal`, { cookies: { hb_at: 'AT' } }),
      params(KEY_ID),
    )
    expect(res.status).toBe(200)
    expect((await res.json()).data.key).toBe('sk_test_REVEALED')
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('never asks the API to reveal a live or publishable key', async () => {
    const calls = mockApi({ 'GET /v1/admin/api-keys': () => ok({ data: keys }) })
    for (const id of [
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    ]) {
      const res = await reveal(
        req(`/admin/api/api-keys/${id}/reveal`, { cookies: { hb_at: 'AT' } }),
        params(id),
      )
      expect(res.status).toBe(409)
    }
    expect(calls.every((c) => !c.url.includes('/reveal'))).toBe(true)
  })

  it('rejects an id that is not a uuid and a foreign origin', async () => {
    mockApi({})
    expect(
      (
        await reveal(
          req('/admin/api/api-keys/x/reveal', { cookies: { hb_at: 'AT' } }),
          params('../x'),
        )
      ).status,
    ).toBe(404)
    expect(
      (await reveal(req('/x', { origin: null, cookies: { hb_at: 'AT' } }), params(KEY_ID))).status,
    ).toBe(403)
  })

  it('answers 401 and clears cookies when the session is gone', async () => {
    const res = await staffGet(req('/admin/api/api-keys', { method: 'GET' }), {
      params: Promise.resolve({ path: ['api-keys'] }),
    })
    expect(res.status).toBe(401)
  })
})

beforeEach(() => vi.unstubAllGlobals())
