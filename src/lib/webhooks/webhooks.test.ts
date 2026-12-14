import { tags } from '@/features/catalog/cache'
import { parseServerEnv } from '@/lib/env/server'
import { buildRequest, buildSample } from '../../../scripts/webhook-send'
import { createDedupe } from './dedupe'
import { tagsForEvent } from './events'
import { MAX_WEBHOOK_BODY, receiveWebhook } from './receiver'
import { sign, signatureHeader, verifySignature } from './signature'

const SECRET = 'whsec_test_secret_one'
const OTHER = 'whsec_test_secret_two'
const NOW = new Date('2026-12-14T10:00:00Z')
const T = Math.floor(NOW.getTime() / 1000)

describe('verifySignature', () => {
  const body = '{"type":"ping"}'
  const header = (secret = SECRET, t = T, raw = body) => `t=${t},v1=${sign(secret, t, raw)}`

  it('accepts a good signature', () => {
    expect(verifySignature(header(), body, [SECRET], NOW)).toBe(true)
  })
  it('refuses a wrong secret and a tampered body', () => {
    expect(verifySignature(header(OTHER), body, [SECRET], NOW)).toBe(false)
    expect(verifySignature(header(), body + ' ', [SECRET], NOW)).toBe(false)
  })
  it('refuses stale and future timestamps, and takes the edge', () => {
    expect(verifySignature(header(SECRET, T - 301), body, [SECRET], NOW)).toBe(false)
    expect(verifySignature(header(SECRET, T + 301), body, [SECRET], NOW)).toBe(false)
    expect(verifySignature(header(SECRET, T - 300), body, [SECRET], NOW)).toBe(true)
  })
  it('refuses malformed headers', () => {
    for (const bad of [
      null,
      '',
      'garbage',
      't=abc,v1=00',
      `t=${T}`,
      `v1=${sign(SECRET, T, body)}`,
      `t=${T},v1=zz`,
      `t=${T},v1=${'a'.repeat(63)}`,
    ])
      expect(verifySignature(bad, body, [SECRET], NOW)).toBe(false)
  })
  it('accepts a second secret in the list (a rotation)', () => {
    expect(verifySignature(header(OTHER), body, [SECRET, OTHER], NOW)).toBe(true)
  })
  it('refuses everything when there is no secret', () => {
    expect(verifySignature(header(), body, [], NOW)).toBe(false)
  })
})

describe('the sign script', () => {
  it('signs what the receiver verifies, and never contains the secret', () => {
    const sample = buildSample('product.updated', 'diya', NOW)
    const { body, headers } = buildRequest(SECRET, sample, NOW)
    expect(verifySignature(headers['haatbase-signature'], body, [SECRET], NOW)).toBe(true)
    expect(JSON.stringify(headers) + body).not.toContain(SECRET)
    expect(headers['haatbase-event-id']).toBe(sample.id)
    expect(signatureHeader(SECRET, body, NOW)).toBe(headers['haatbase-signature'])
  })
})

function setup(secrets: string[] = [SECRET]) {
  const expired: string[] = []
  const logs: string[] = []
  const dedupe = createDedupe()
  const call = (
    body: string,
    headers: Record<string, string> = {},
    init: { signed?: boolean } = {},
  ) => {
    const h = new Headers(headers)
    if (init.signed !== false && !h.has('haatbase-signature'))
      h.set('haatbase-signature', signatureHeader(SECRET, body, NOW))
    return receiveWebhook(
      new Request('http://x/api/webhooks/haatbase', { method: 'POST', headers: h, body }),
      {
        secrets,
        expire: (t) => void expired.push(t),
        dedupe,
        now: () => NOW,
        log: (l) => void logs.push(l),
      },
    )
  }
  return { expired, logs, call }
}
const event = (type: string, data: unknown, id = 'evt-1') => JSON.stringify({ id, type, data })

describe('receiveWebhook', () => {
  it('answers 503 and nothing else when no secret is configured', async () => {
    const { call, expired } = setup([])
    const res = await call(event('ping', {}))
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'webhook_not_configured' })
    expect(expired).toEqual([])
  })
  it('answers 401 with no detail for a bad signature, a missing one and a stale one', async () => {
    const { call, expired } = setup()
    const body = event('product.updated', { slug: 'diya' })
    for (const headers of [
      { 'haatbase-signature': `t=${T},v1=${'0'.repeat(64)}` },
      { 'haatbase-signature': '' },
      { 'haatbase-signature': `t=${T - 1000},v1=${sign(SECRET, T - 1000, body)}` },
    ]) {
      const res = await call(body, headers)
      expect(res.status).toBe(401)
      expect(await res.text()).toBe('')
    }
    expect(expired).toEqual([])
  })
  it('refuses a body over the cap with 413, before the signature', async () => {
    const { call } = setup()
    const res = await call('x'.repeat(MAX_WEBHOOK_BODY + 1), {}, { signed: false })
    expect(res.status).toBe(413)
  })
  it('expires the product, catalog, category and collection tags of a product event', async () => {
    const { call, expired } = setup()
    const res = await call(
      event('product.updated', {
        slug: 'diya',
        categories: [{ slug: 'lamps' }, { slug: 'lamps' }],
        collections: [{ slug: 'festive' }],
      }),
      { 'haatbase-event-id': 'e1' },
    )
    expect(res.status).toBe(200)
    expect(expired.sort()).toEqual(
      [
        tags.catalog,
        tags.product('diya'),
        tags.category('lamps'),
        tags.collection('festive'),
      ].sort(),
    )
  })
  it('answers a repeated event id with 200 and does the work once', async () => {
    const { call, expired } = setup()
    const body = event('product.deleted', { slug: 'diya' })
    await call(body, { 'haatbase-event-id': 'same' })
    const n = expired.length
    const again = await call(body, { 'haatbase-event-id': 'same' })
    expect(again.status).toBe(200)
    expect(expired).toHaveLength(n)
  })
  it('does nothing for ping and for unknown events, and never throws on odd shapes', async () => {
    const { call, expired } = setup()
    for (const [i, body] of [
      event('ping', {}),
      event('order.created', { id: 1 }),
      JSON.stringify({ type: 'product.updated' }),
      JSON.stringify({ type: 'product.updated', data: { slug: 5, categories: 'x' } }),
      JSON.stringify([1, 2]),
      JSON.stringify(null),
    ].entries()) {
      const res = await call(body, { 'haatbase-event-id': `odd-${i}` })
      expect(res.status).toBe(200)
    }
    // Only the two product.updated bodies expire the bare catalog tag.
    expect(expired.every((t) => t === tags.catalog)).toBe(true)
  })
  it('answers 400 for signed text that is not JSON', async () => {
    expect((await setup().call('not json')).status).toBe(400)
  })
  it('logs the type and id only, never the payload', async () => {
    const { call, logs } = setup()
    await call(event('product.updated', { slug: 'diya', secretNote: 'customer@example.com' }), {
      'haatbase-event-id': 'log-1',
    })
    expect(logs.join('\n')).toContain('product.updated log-1')
    expect(logs.join('\n')).not.toMatch(/customer@example|diya/)
  })
})

describe('tagsForEvent', () => {
  it('product.deleted uses the slug it carries', () => {
    expect(tagsForEvent('product.deleted', { id: 'x', slug: 'diya' })).toEqual([
      tags.catalog,
      tags.product('diya'),
    ])
  })
  it('stock.low uses the slug when present, else the catalog', () => {
    expect(tagsForEvent('stock.low', { productId: 'x' })).toEqual([tags.catalog])
    expect(tagsForEvent('stock.low', { slug: 'diya' })).toEqual([
      tags.product('diya'),
      tags.catalog,
    ])
  })
  it('ignores a slug that is not a plain slug', () => {
    expect(tagsForEvent('product.updated', { slug: '../x y' })).toEqual([tags.catalog])
  })
  it('does nothing for other events', () => {
    for (const t of ['ping', 'order.created', 'customer.created', undefined, 7])
      expect(tagsForEvent(t, { slug: 'diya' })).toEqual([])
  })
})

describe('createDedupe', () => {
  it('forgets after the time and stays under its size', () => {
    const d = createDedupe({ ttlMs: 1000, max: 2 })
    d.add('a', 0)
    expect(d.has('a', 500)).toBe(true)
    expect(d.has('a', 2000)).toBe(false)
    d.add('b', 3000)
    d.add('c', 3001)
    d.add('d', 3002)
    expect(d.size).toBe(2)
    expect(d.has('b', 3003)).toBe(false)
  })
})

describe('HAATBASE_WEBHOOK_SECRET', () => {
  it('is empty when unset, a list when set, and must start with whsec_', () => {
    expect(parseServerEnv({}).webhookSecrets).toEqual([])
    expect(
      parseServerEnv({ HAATBASE_WEBHOOK_SECRET: ' whsec_a , whsec_b ' }).webhookSecrets,
    ).toEqual(['whsec_a', 'whsec_b'])
    expect(() => parseServerEnv({ HAATBASE_WEBHOOK_SECRET: 'whsec_a,nope_value' })).toThrow(
      /HAATBASE_WEBHOOK_SECRET/,
    )
    try {
      parseServerEnv({ HAATBASE_WEBHOOK_SECRET: 'nope_hunter2value' })
    } catch (e) {
      expect((e as Error).message).not.toContain('hunter2value')
    }
  })
})
