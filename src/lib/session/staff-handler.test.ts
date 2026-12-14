import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleStaffRequest, MAX_STAFF_BODY } from './staff-handler'

const revalidateTag = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidateTag }))

const ORIGIN = 'http://localhost:3000'
const id = '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b'

function req(
  path: string,
  init: {
    method?: string
    origin?: string | null
    body?: string
    headers?: Record<string, string>
    cookies?: string
  } = {},
) {
  const headers: Record<string, string> = {
    host: 'localhost:3000',
    cookie: init.cookies ?? 'hb_at=AT; hb_env=test',
    ...init.headers,
  }
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body,
  })
}

function mockApi(answer: () => Response) {
  const calls: { url: string; init?: RequestInit }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      return answer()
    }),
  )
  return calls
}
const jsonRes = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })

afterEach(() => {
  vi.unstubAllGlobals()
  revalidateTag.mockReset()
})

describe('handleStaffRequest', () => {
  it('forwards a GET with the token, env header and only allowed query keys', async () => {
    const calls = mockApi(() => jsonRes({ data: [] }))
    const res = await handleStaffRequest(
      req('/admin/api/products?status=active&evil=1', { cookies: 'hb_at=AT; hb_env=live' }),
      ['products'],
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe('http://localhost:4000/v1/admin/products?status=active')
    const h = calls[0]!.init!.headers as Record<string, string>
    expect(h.authorization).toBe('Bearer AT')
    expect(h['haatbase-env']).toBe('live')
  })

  it('answers 404 without calling the API for unknown paths, tricks and wrong methods', async () => {
    const calls = mockApi(() => jsonRes({}))
    const cases: [string, string, string[]][] = [
      ['GET', '/admin/api/auth/login', ['auth', 'login']],
      ['GET', '/admin/api/products/%2e%2e/webhooks', ['products', '..', 'webhooks']],
      ['GET', '/admin/api/products%2Fx', ['products/x']],
      ['GET', `/admin/api/products//${id}`, ['products', id]],
      ['PUT', `/admin/api/products/${id}`, ['products', id]],
    ]
    for (const [method, path, segs] of cases) {
      const res = await handleStaffRequest(req(path, { method }), segs)
      expect(res.status, `${method} ${path}`).toBe(404)
    }
    expect(calls).toHaveLength(0)
  })

  it('answers 400 for a bad filter value', async () => {
    const calls = mockApi(() => jsonRes({}))
    const res = await handleStaffRequest(req('/admin/api/products?status=nope'), ['products'])
    expect(res.status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('refuses writes without our own Origin, and allows GET without one', async () => {
    const calls = mockApi(() => jsonRes({ data: {} }))
    for (const origin of [null, 'http://evil.example', 'null']) {
      const res = await handleStaffRequest(
        req('/admin/api/products', { method: 'POST', origin, body: '{}' }),
        ['products'],
      )
      expect(res.status).toBe(403)
    }
    const get = await handleStaffRequest(req('/admin/api/products', { origin: null }), ['products'])
    expect(get.status).toBe(200)
    expect(calls).toHaveLength(1)
  })

  it('forwards a JSON body and drops one on a route without a body', async () => {
    const calls = mockApi(() => jsonRes({ data: {} }, 201))
    await handleStaffRequest(
      req('/admin/api/products', { method: 'POST', body: '{"title":"Diya"}' }),
      ['products'],
    )
    expect(calls[0]!.init!.body).toBe('{"title":"Diya"}')
    expect((calls[0]!.init!.headers as Record<string, string>)['content-type']).toBe(
      'application/json',
    )
    await handleStaffRequest(
      req(`/admin/api/media/${id}/complete`, { method: 'POST', body: '{"x":1}' }),
      ['media', id, 'complete'],
    )
    expect(calls[1]!.init!.body).toBeUndefined()
  })

  it('refuses a body above the cap before calling the API', async () => {
    const calls = mockApi(() => jsonRes({}))
    const res = await handleStaffRequest(
      req('/admin/api/products', { method: 'POST', body: 'a'.repeat(MAX_STAFF_BODY + 1) }),
      ['products'],
    )
    expect(res.status).toBe(413)
    expect(calls).toHaveLength(0)
  })

  it('passes Idempotency-Key only on rules that allow it, and refuses a bad one', async () => {
    const calls = mockApi(() => jsonRes({ data: {} }, 201, { 'idempotent-replayed': 'true' }))
    const ok = await handleStaffRequest(
      req('/admin/api/orders', {
        method: 'POST',
        body: '{}',
        headers: { 'idempotency-key': 'key-12345678' },
      }),
      ['orders'],
    )
    expect((calls[0]!.init!.headers as Record<string, string>)['idempotency-key']).toBe(
      'key-12345678',
    )
    expect(ok.headers.get('idempotent-replayed')).toBe('true')
    await handleStaffRequest(
      req('/admin/api/products', {
        method: 'POST',
        body: '{}',
        headers: { 'idempotency-key': 'key-12345678' },
      }),
      ['products'],
    )
    expect((calls[1]!.init!.headers as Record<string, string>)['idempotency-key']).toBeUndefined()
    const bad = await handleStaffRequest(
      req('/admin/api/orders', {
        method: 'POST',
        body: '{}',
        headers: { 'idempotency-key': 'a b' },
      }),
      ['orders'],
    )
    expect(bad.status).toBe(400)
  })

  it('streams a PDF with its content type and filename', async () => {
    mockApi(
      () =>
        new Response('%PDF-1.7', {
          status: 200,
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': 'attachment; filename="INV-000001.pdf"',
            'set-cookie': 'x=1',
            'x-internal': 'no',
          },
        }),
    )
    const res = await handleStaffRequest(req(`/admin/api/orders/${id}/invoice.pdf`), [
      'orders',
      id,
      'invoice.pdf',
    ])
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('content-disposition')).toContain('INV-000001.pdf')
    expect(res.headers.get('x-internal')).toBeNull()
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(await res.text()).toBe('%PDF-1.7')
  })

  it('passes API errors and retry-after through', async () => {
    mockApi(() =>
      jsonRes({ error: { code: 'RATE_LIMITED', message: 'slow down' } }, 429, {
        'retry-after': '7',
      }),
    )
    const res = await handleStaffRequest(req('/admin/api/products'), ['products'])
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBe('7')
    expect((await res.json()).error.code).toBe('RATE_LIMITED')
  })

  it('sends 204 with no body', async () => {
    mockApi(() => new Response(null, { status: 204 }))
    const res = await handleStaffRequest(req(`/admin/api/products/${id}`, { method: 'DELETE' }), [
      'products',
      id,
    ])
    expect(res.status).toBe(204)
  })

  it('answers 401 SESSION_EXPIRED and clears cookies when there is no session', async () => {
    const calls = mockApi(() => jsonRes({}))
    const res = await handleStaffRequest(req('/admin/api/products', { cookies: '' }), ['products'])
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('SESSION_EXPIRED')
    const set = res.headers.getSetCookie()
    expect(set.some((c) => c.startsWith('hb_at=;') || /hb_at=; /.test(c))).toBe(true)
    expect(calls).toHaveLength(0)
  })

  it('refreshes once on a 401 and retries with the new token', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${new URL(url).pathname}`)
        if (url.endsWith('/auth/refresh'))
          return jsonRes({
            accessToken: 'NEW-AT',
            refreshToken: 'NEW-RT',
            expiresIn: 900,
            staff: { id: 's', name: 'M', email: 'm@x.example' },
            store: {
              id: 'st',
              name: 'S',
              slug: 's',
              liveModeStatus: 'not_requested',
              role: { key: 'owner', name: 'Owner' },
            },
            stores: [],
          })
        const auth = (init?.headers as Record<string, string>).authorization
        return auth === 'Bearer NEW-AT' ? jsonRes({ data: [] }) : jsonRes({ error: {} }, 401)
      }),
    )
    const res = await handleStaffRequest(
      req('/admin/api/products', { cookies: 'hb_at=OLD; hb_rt=RT-unique-1' }),
      ['products'],
    )
    expect(res.status).toBe(200)
    expect(calls).toEqual([
      'GET /v1/admin/products',
      'POST /v1/admin/auth/refresh',
      'GET /v1/admin/products',
    ])
    expect(res.headers.getSetCookie().some((c) => c.startsWith('hb_at=NEW-AT'))).toBe(true)
  })

  it('answers 502 when the API cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('down'))),
    )
    const res = await handleStaffRequest(req('/admin/api/products'), ['products'])
    expect(res.status).toBe(502)
    expect((await res.json()).error.code).toBe('NETWORK_ERROR')
  })
  describe('storefront revalidation', () => {
    const write = (path: string, method: string, segs: string[], body = '{}') =>
      handleStaffRequest(req(path, { method, body }), segs)

    it('expires the store tag at once after a store write that succeeded', async () => {
      mockApi(() => jsonRes({ data: {} }))
      const res = await write('/admin/api/store', 'PATCH', ['store'])
      expect(res.status).toBe(200)
      expect(revalidateTag.mock.calls).toEqual([['store', { expire: 0 }]])
    })

    it('expires the store and every page after a page write or delete', async () => {
      mockApi(() => jsonRes({ data: {} }, 201))
      await write('/admin/api/pages', 'POST', ['pages'])
      expect(revalidateTag.mock.calls).toEqual([
        ['store', { expire: 0 }],
        ['pages', { expire: 0 }],
      ])
      revalidateTag.mockReset()
      mockApi(() => new Response(null, { status: 204 }))
      await handleStaffRequest(req(`/admin/api/pages/${id}`, { method: 'DELETE' }), ['pages', id])
      expect(revalidateTag.mock.calls.map((c) => c[0])).toEqual(['store', 'pages'])
    })

    it('does not expire anything when the API refuses the write', async () => {
      for (const status of [400, 403, 409, 422, 500]) {
        mockApi(() => jsonRes({ error: { code: 'X', message: 'no' } }, status))
        const res = await write('/admin/api/store', 'PATCH', ['store'])
        expect(res.status).toBe(status)
      }
      expect(revalidateTag).not.toHaveBeenCalled()
    })

    it('does not expire anything when the API cannot be reached or a request is refused first', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new Error('down')
        }),
      )
      expect((await write('/admin/api/store', 'PATCH', ['store'])).status).toBe(502)
      const foreign = await handleStaffRequest(
        req('/admin/api/store', { method: 'PATCH', origin: 'http://evil.example', body: '{}' }),
        ['store'],
      )
      expect(foreign.status).toBe(403)
      expect(revalidateTag).not.toHaveBeenCalled()
    })

    it('leaves reads and writes of other areas alone', async () => {
      mockApi(() => jsonRes({ data: {} }))
      await handleStaffRequest(req('/admin/api/store'), ['store'])
      await write('/admin/api/shipping-zones', 'POST', ['shipping-zones'])
      await write('/admin/api/roles', 'POST', ['roles'])
      expect(revalidateTag).not.toHaveBeenCalled()
    })
  })
})
