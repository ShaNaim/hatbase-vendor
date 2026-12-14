import { describe, expect, it } from 'vitest'
import { readTextLimited } from './body-limit'
import { hasPathTrick } from './route-guards'
import { matchStaffRoute, PARAMS, STAFF_RULES } from './staff-rules'

const id = '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b'
const id2 = '9a1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5c'
const q = (s: string) => new URLSearchParams(s)

function route(method: string, parts: string[], query = '') {
  const m = matchStaffRoute(method, parts, q(query))
  return m.kind === 'route' ? m.route : null
}

describe('matchStaffRoute', () => {
  it('builds the upstream path from literal parts and uuids', () => {
    expect(route('GET', ['products', id])?.upstream).toBe(`/v1/admin/products/${id}`)
    expect(route('PATCH', ['products', id, 'variants', id2])?.upstream).toBe(
      `/v1/admin/products/${id}/variants/${id2}`,
    )
    expect(route('POST', ['orders', id, 'payments', id2, 'mark-paid'])?.upstream).toBe(
      `/v1/admin/orders/${id}/payments/${id2}/mark-paid`,
    )
  })

  it('covers the calls part B needs', () => {
    const calls: [string, string[]][] = [
      ['GET', ['orders']],
      ['POST', ['orders']],
      ['GET', ['orders', id]],
      ['GET', ['orders', id, 'events']],
      ['POST', ['orders', id, 'transition']],
      ['POST', ['orders', id, 'confirm']],
      ['POST', ['orders', id, 'notes']],
      ['POST', ['orders', id, 'shipments']],
      ['PATCH', ['orders', id, 'shipments', id2]],
      ['POST', ['orders', id, 'refunds']],
      ['POST', ['orders', id, 'refunds', id2, 'retry']],
      ['GET', ['orders', id, 'invoice.pdf']],
      ['GET', ['customers']],
      ['GET', ['customers', id]],
      ['GET', ['customers', id, 'orders']],
      ['PATCH', ['customers', id]],
      ['GET', ['coupons']],
      ['POST', ['coupons']],
      ['PATCH', ['coupons', id]],
      ['DELETE', ['coupons', id]],
      ['GET', ['coupons', id]],
      ['GET', ['shipping-zones']],
    ]
    for (const [m, p] of calls) expect(route(m, p), `${m} ${p.join('/')}`).not.toBeNull()
  })

  it('covers the settings calls, and only with the methods the API documents', () => {
    const allowed: [string, string[]][] = [
      ['GET', ['store']],
      ['PATCH', ['store']],
      ['GET', ['pages']],
      ['POST', ['pages']],
      ['GET', ['pages', id]],
      ['PATCH', ['pages', id]],
      ['DELETE', ['pages', id]],
      ['PATCH', ['media', id]],
      ['POST', ['shipping-zones']],
      ['PATCH', ['shipping-zones', id]],
      ['DELETE', ['shipping-zones', id]],
      ['POST', ['shipping-zones', id, 'rates']],
      ['PATCH', ['shipping-rates', id]],
      ['DELETE', ['shipping-rates', id]],
      ['GET', ['payments', 'gateways']],
      ['PUT', ['payments', 'gateways', 'sslcommerz']],
      ['DELETE', ['payments', 'gateways', 'sslcommerz']],
      ['GET', ['notifications', 'settings']],
      ['PUT', ['notifications', 'settings']],
      ['GET', ['notifications', 'test-recipients']],
      ['POST', ['notifications', 'test-recipients']],
      ['POST', ['notifications', 'test-recipients', id, 'verify']],
      ['DELETE', ['notifications', 'test-recipients', id]],
      ['GET', ['email', 'settings']],
      ['PUT', ['email', 'settings']],
      ['GET', ['email', 'templates']],
      ['POST', ['email', 'templates', 'preview']],
      ['PUT', ['email', 'templates', 'order.confirmed', 'bn']],
      ['DELETE', ['email', 'templates', 'staff.order_placed', 'en']],
      ['GET', ['whatsapp', 'account']],
      ['GET', ['whatsapp', 'templates']],
      ['POST', ['whatsapp', 'templates', 'sync']],
      ['GET', ['staff']],
      ['POST', ['staff', 'invites']],
      ['PATCH', ['staff', id]],
      ['DELETE', ['staff', id]],
      ['POST', ['staff', id, 'resend-invite']],
      ['GET', ['roles']],
      ['POST', ['roles']],
      ['PATCH', ['roles', id]],
      ['DELETE', ['roles', id]],
    ]
    for (const [m, p] of allowed) expect(route(m, p), `${m} ${p.join('/')}`).not.toBeNull()
    const refused: [string, string[]][] = [
      // No single-zone or single-page read, no whatsapp credentials, no other gateway
      ['GET', ['shipping-zones', id]],
      ['PUT', ['whatsapp', 'account']],
      ['DELETE', ['whatsapp', 'account']],
      ['PUT', ['payments', 'gateways', 'stripe']],
      ['GET', ['payments', 'gateways', 'sslcommerz']],
      ['PUT', ['store']],
      ['DELETE', ['store']],
      ['PUT', ['staff', id]],
      ['POST', ['staff']],
      ['GET', ['staff', 'invites']],
      ['PUT', ['roles', id]],
      ['GET', ['roles', id]],
    ]
    for (const [m, p] of refused) expect(route(m, p), `${m} ${p.join('/')}`).toBeNull()
  })

  it('takes an event key and a locale only in their own shape', () => {
    const base = ['email', 'templates']
    for (const bad of [
      'Order',
      'order..x',
      '.x',
      'x.',
      'order-confirmed',
      '1order',
      'a b',
      'ORDER.X',
    ])
      expect(route('PUT', [...base, bad, 'en']), bad).toBeNull()
    for (const bad of ['fr', 'EN', 'en-US', 'e', ''])
      expect(route('PUT', [...base, 'order.confirmed', bad]), bad).toBeNull()
    expect(route('PUT', [...base, 'order.confirmed', 'en'])?.upstream).toBe(
      '/v1/admin/email/templates/order.confirmed/en',
    )
    // The literal `preview` route is not an event key with a missing locale.
    expect(route('PUT', [...base, 'preview'])).toBeNull()
  })

  it('says which storefront cache areas a write refreshes, and only for those writes', () => {
    expect(route('PATCH', ['store'])?.revalidates).toEqual(['store'])
    expect(route('POST', ['pages'])?.revalidates).toEqual(['store', 'pages'])
    expect(route('PATCH', ['pages', id])?.revalidates).toEqual(['store', 'pages'])
    expect(route('DELETE', ['pages', id])?.revalidates).toEqual(['store', 'pages'])
    expect(route('PATCH', ['media', id])?.revalidates).toEqual(['store'])
    expect(route('GET', ['store'])?.revalidates).toEqual([])
    expect(route('GET', ['pages'])?.revalidates).toEqual([])
    expect(route('PATCH', ['products', id])?.revalidates).toEqual([])
    expect(route('POST', ['roles'])?.revalidates).toEqual([])
    // Only a rule that changes the storefront may name an area, and never a read.
    for (const r of STAFF_RULES) if (r.method === 'GET') expect(r.revalidates).toBeUndefined()
  })

  it('marks streams, bodies and idempotency per rule', () => {
    expect(route('GET', ['orders', id, 'invoice.pdf'])).toMatchObject({ stream: true, body: false })
    expect(route('POST', ['orders'])).toMatchObject({ body: true, idempotent: true })
    expect(route('POST', ['orders', id, 'refunds'])?.idempotent).toBe(true)
    // Confirm takes a (possibly empty) JSON object: the API refuses a call with no body.
    expect(route('POST', ['orders', id, 'confirm'])).toMatchObject({
      body: true,
      idempotent: false,
    })
    expect(route('PATCH', ['products', id])).toMatchObject({ body: true, idempotent: false })
    expect(route('GET', ['products'])).toMatchObject({ body: false, stream: false })
  })

  it('covers billing, developers, messages, the audit log, onboarding and live mode', () => {
    const calls: [string, string[]][] = [
      ['GET', ['billing', 'subscription']],
      ['POST', ['billing', 'subscription']],
      ['GET', ['billing', 'plans']],
      ['POST', ['billing', 'subscription', 'change']],
      ['POST', ['billing', 'subscription', 'cancel']],
      ['POST', ['billing', 'subscription', 'resume']],
      ['GET', ['billing', 'addons']],
      ['POST', ['billing', 'addons']],
      ['DELETE', ['billing', 'addons', id]],
      ['GET', ['billing', 'invoices']],
      ['GET', ['billing', 'invoices', id]],
      ['GET', ['billing', 'invoices', id, 'pdf']],
      ['POST', ['api-keys']],
      ['PATCH', ['api-keys', id]],
      ['POST', ['api-keys', id, 'rotate']],
      ['POST', ['api-keys', id, 'revoke']],
      ['GET', ['webhook-events']],
      ['GET', ['webhooks']],
      ['POST', ['webhooks']],
      ['GET', ['webhooks', id]],
      ['PATCH', ['webhooks', id]],
      ['DELETE', ['webhooks', id]],
      ['POST', ['webhooks', id, 'rotate-secret']],
      ['POST', ['webhooks', id, 'test']],
      ['GET', ['webhooks', id, 'deliveries']],
      ['GET', ['webhook-deliveries', id]],
      ['POST', ['webhook-deliveries', id, 'replay']],
      ['GET', ['messages']],
      ['GET', ['messages', id]],
      ['GET', ['audit-logs']],
      ['GET', ['onboarding']],
      ['GET', ['live-mode']],
      ['POST', ['live-mode', 'request']],
    ]
    for (const [method, parts] of calls)
      expect(route(method, parts), `${method} ${parts}`).not.toBeNull()
    expect(route('GET', ['billing', 'invoices', id, 'pdf'])).toMatchObject({ stream: true })
    expect(route('POST', ['webhook-deliveries', id, 'replay'])).toMatchObject({
      idempotent: true,
      body: false,
    })
    expect(route('POST', ['billing', 'subscription', 'resume'])?.body).toBe(false)
    // The key's secret never goes through the table: only the dedicated reveal route.
    expect(route('POST', ['api-keys', id, 'reveal'])).toBeNull()
    // Keys are created, edited, rotated and revoked, never deleted or listed by id.
    expect(route('DELETE', ['api-keys', id])).toBeNull()
    expect(route('GET', ['api-keys', id])).toBeNull()
    expect(route('PUT', ['billing', 'subscription'])).toBeNull()
  })

  it('passes the log filters and refuses values of the wrong shape', () => {
    const ok: [string[], string][] = [
      [['messages'], 'channel=email&status=suppressed&q=%2B8801&eventKey=order.confirmed&limit=25'],
      [['messages'], 'from=2026-12-01T00:00:00.000Z&to=2026-12-02'],
      [['audit-logs'], `actorType=staff&actorId=${id}&action=product.&env=test&targetType=product`],
      [['webhooks', id, 'deliveries'], 'status=dead&event=product.updated&cursor=abc'],
    ]
    for (const [parts, qs] of ok) expect(route('GET', parts, qs), `${parts} ${qs}`).not.toBeNull()
    const bad: [string[], string][] = [
      [['messages'], 'channel=sms'],
      [['messages'], 'status=bounced'],
      [['messages'], 'direction=sideways'],
      [['audit-logs'], 'actorType=robot'],
      [['audit-logs'], 'actorId=nope'],
      [['audit-logs'], 'env=prod'],
      [['audit-logs'], 'action=../x'],
      [['webhooks', id, 'deliveries'], 'status=ok'],
    ]
    for (const [parts, qs] of bad)
      expect(matchStaffRoute('GET', parts, q(qs)).kind, `${parts} ${qs}`).toBe('bad_query')
    expect(route('GET', ['billing', 'invoices'], 'status=paid&limit=5')?.upstream).toBe(
      '/v1/admin/billing/invoices?limit=5',
    )
  })

  it('refuses the wrong method for a known path', () => {
    expect(route('DELETE', ['orders', id])).toBeNull()
    expect(route('GET', ['inventory', 'adjust'])).toBeNull()
    expect(route('PUT', ['products', id])).toBeNull()
    expect(route('POST', ['analytics', 'summary'])).toBeNull()
    expect(route('TRACE', ['products'])).toBeNull()
    expect(route('OPTIONS', ['products'])).toBeNull()
  })

  it('refuses unknown paths, extra or missing segments', () => {
    expect(route('GET', ['billing'])).toBeNull()
    expect(route('GET', ['billing', 'secret'])).toBeNull()
    expect(route('POST', ['webhooks', id, 'secret'])).toBeNull()
    expect(route('GET', ['products', id, 'secret'])).toBeNull()
    expect(route('GET', [])).toBeNull()
    expect(route('GET', ['a', 'b', 'c', 'd', 'e', 'f'])).toBeNull()
    expect(route('POST', ['api-keys', id, 'reveal'])).toBeNull()
    expect(route('GET', ['auth', 'login'])).toBeNull()
    expect(route('POST', ['auth', 'logout'])).toBeNull()
  })

  it('needs a uuid where :id stands', () => {
    for (const bad of ['x', '123', `${id}0`, id.slice(1), '..', '.', `${id}%2f..`, 'all']) {
      expect(route('GET', ['products', bad]), bad).toBeNull()
    }
    expect(route('GET', ['products', id.toUpperCase()])).not.toBeNull()
  })

  it('refuses segments with slashes, dots or odd characters', () => {
    const odd = ['products/..', '..', '.', 'pro ducts', 'products?x', 'a\\b', 'x'.repeat(65)]
    for (const bad of odd) expect(route('GET', [bad]), bad).toBeNull()
    expect(route('GET', ['products', '..', id])).toBeNull()
  })

  it('passes listed query keys and drops unknown ones', () => {
    const r = route(
      'GET',
      ['products'],
      'status=active&q=diya&limit=20&cursor=abc_-1&evil=1&lowStock=true',
    )
    const params = new URLSearchParams(r?.upstream.split('?')[1])
    expect([...params.keys()].sort()).toEqual(['cursor', 'limit', 'lowStock', 'q', 'status'])
    expect(params.get('q')).toBe('diya')
    expect(params.has('evil')).toBe(false)
  })

  it('drops every query key on a route that lists none', () => {
    expect(route('GET', ['products', id], 'limit=5&status=active')?.upstream).toBe(
      `/v1/admin/products/${id}`,
    )
  })

  it('refuses a listed key whose value does not fit', () => {
    const cases: [string[], string][] = [
      [['products'], 'status=hacked'],
      [['products'], 'limit=abc'],
      [['products'], 'limit=1000'],
      [['products'], 'categoryId=not-a-uuid'],
      [['products'], 'lowStock=yes'],
      [['products'], 'cursor=a b'],
      [['products'], `q=${'x'.repeat(101)}`],
      [['products'], 'q=bad%00char'],
      [['analytics', 'summary'], 'range=1y'],
      [['analytics', 'sales'], 'interval=hour'],
      [['analytics', 'summary'], 'from=yesterday'],
      [['orders'], 'status=shipped2'],
      [['orders'], 'paymentMethod=card'],
      [['customers'], 'acceptsMarketing=1'],
      [['categories'], 'parentId=..'],
    ]
    for (const [parts, qs] of cases) {
      expect(matchStaffRoute('GET', parts, q(qs)).kind, `${parts} ${qs}`).toBe('bad_query')
    }
  })

  it('accepts the documented filter values', () => {
    const ok: [string[], string][] = [
      [['categories'], 'parentId=root&tree=true'],
      [['categories'], `parentId=${id}`],
      [['analytics', 'sales'], 'range=30d&interval=day'],
      [['analytics', 'summary'], 'range=custom&from=2026-12-01&to=2026-12-09'],
      [['orders'], 'createdFrom=2026-12-01T00:00:00.000Z&q=%231001&sort=-grandTotal'],
      [['customers'], 'tags=vip&status=disabled&sort=name'],
      [['data-jobs'], 'kind=import&status=completed_with_errors'],
    ]
    for (const [parts, qs] of ok) expect(route('GET', parts, qs), `${parts} ${qs}`).not.toBeNull()
  })

  it('uses only short literal parts and at most five segments', () => {
    for (const r of STAFF_RULES) {
      expect(r.parts.length).toBeLessThanOrEqual(5)
      for (const p of r.parts) expect(p in PARAMS || /^[a-z.-]+$/.test(p)).toBe(true)
    }
  })
})

describe('hasPathTrick (staff paths)', () => {
  it.each([
    '/admin/api/products/%2e%2e/x',
    '/admin/api/products%2Fx',
    '/admin/api/products/%5cx',
    '/admin/api/products/%00',
    '/admin/api/products/../x',
    '/admin/api/products/./x',
    '/admin/api/products//x',
    '/admin/api/products\\x',
    '/admin/api/products/..',
  ])('refuses %s', (p) => expect(hasPathTrick(p)).toBe(true))
  it.each(['/admin/api/products', `/admin/api/orders/${id}/invoice.pdf`, '/admin/api/api-keys'])(
    'allows %s',
    (p) => expect(hasPathTrick(p)).toBe(false),
  )
})

describe('readTextLimited', () => {
  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request('http://x.example/', { method: 'POST', body, headers })
  it('reads a small body', async () => {
    expect(await readTextLimited(post('{"a":"বাংলা"}'), 100)).toBe('{"a":"বাংলা"}')
    expect(await readTextLimited(new Request('http://x.example/'), 10)).toBe('')
  })
  it('counts bytes, not characters', async () => {
    expect(await readTextLimited(post('বাংলা'), 10)).toBeNull() // 5 letters, 15 bytes
    expect(await readTextLimited(post('বাংলা'), 15)).toBe('বাংলা')
  })
  it('refuses on the declared length and on the real size', async () => {
    expect(await readTextLimited(post('a', { 'content-length': '500' }), 100)).toBeNull()
    const chunked = new Request('http://x.example/', {
      method: 'POST',
      body: new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('a'.repeat(60)))
          c.enqueue(new TextEncoder().encode('a'.repeat(60)))
          c.close()
        },
      }),
      duplex: 'half',
    } as RequestInit)
    expect(await readTextLimited(chunked, 100)).toBeNull()
  })
})
