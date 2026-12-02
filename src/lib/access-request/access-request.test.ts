import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAnonymousClient } from '@/lib/haatbase/public'
import { createAccessRequestSchema, englishMessages } from './schema'
import { mapValidationDetails, submitAccessRequest } from './submit'

const valid = {
  businessName: 'Mati & Moni',
  contactName: 'Moni Akter',
  email: 'owner@example.com',
  phone: '+880 1712-345678',
  whatsapp: '',
  website: 'matiandmoni.example',
  intendedUse: 'We sell handmade clay, jute and kantha goods online.',
  expectedProductCount: '25',
  planSlug: 'growth',
}

const schema = createAccessRequestSchema(englishMessages)

function issues(input: Record<string, unknown>) {
  const r = schema.safeParse(input)
  const out: Record<string, string> = {}
  if (!r.success) for (const i of r.error.issues) out[String(i.path[0])] ??= i.message
  return out
}

describe('access request schema', () => {
  it('accepts valid input and cleans it into the API payload', () => {
    const r = schema.parse(valid)
    expect(r).toEqual({
      businessName: 'Mati & Moni',
      contactName: 'Moni Akter',
      email: 'owner@example.com',
      phone: '+8801712345678',
      whatsapp: undefined,
      website: 'https://matiandmoni.example',
      intendedUse: valid.intendedUse,
      expectedProductCount: 25,
      planSlug: 'growth',
    })
  })

  it('works without the optional fields', () => {
    const r = schema.parse({ ...valid, website: undefined, whatsapp: undefined, planSlug: '' })
    expect(r.planSlug).toBeUndefined()
    expect(r.website).toBeUndefined()
  })

  it('mirrors the API limits', () => {
    expect(issues({ ...valid, businessName: 'x' }).businessName).toMatch(/at least 2/)
    expect(issues({ ...valid, contactName: '' }).contactName).toBe(englishMessages.required)
    expect(issues({ ...valid, intendedUse: 'too short' }).intendedUse).toMatch(/at least 20/)
    expect(issues({ ...valid, intendedUse: 'x'.repeat(2001) }).intendedUse).toMatch(/at most 2000/)
    expect(issues({ ...valid, email: 'nope' }).email).toBe(englishMessages.email)
    expect(issues({ ...valid, phone: '01712345678' }).phone).toBe(englishMessages.phone)
    expect(issues({ ...valid, whatsapp: '123' }).whatsapp).toBe(englishMessages.phone)
    expect(issues({ ...valid, expectedProductCount: '-1' }).expectedProductCount).toBe(
      englishMessages.count,
    )
    expect(issues({ ...valid, expectedProductCount: '10000001' }).expectedProductCount).toMatch(
      /0 to 10000000/,
    )
    expect(issues({ ...valid, website: 'not a url' }).website).toBe(englishMessages.url)
  })
})

describe('mapValidationDetails', () => {
  it('puts messages on their fields and keeps unknown paths as a general message', () => {
    const r = mapValidationDetails([
      { path: 'email', message: 'Invalid email address' },
      { path: 'phone', message: 'bad' },
      { path: 'email', message: 'second ignored' },
      { path: 'planSlug', message: 'Unknown plan' },
      { path: 'other', message: 'odd' },
    ])
    expect(r.fields).toEqual({
      email: 'Invalid email address',
      phone: 'bad',
      planSlug: 'Unknown plan',
    })
    expect(r.general).toBe('other: odd')
  })
  it('copes with junk', () => {
    expect(mapValidationDetails(undefined)).toEqual({ fields: {}, general: undefined })
  })
})

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('submitAccessRequest', () => {
  afterEach(() => vi.unstubAllGlobals())
  const payload = schema.parse(valid)

  it('posts the payload to the public endpoint without credentials', async () => {
    const f = respond(202, { data: { status: 'received' } })
    expect(await submitAccessRequest(payload, createAnonymousClient('http://api.test'))).toEqual({
      status: 'received',
    })
    const req = f.mock.calls[0] as unknown as [Request]
    expect(req[0].url).toBe('http://api.test/v1/public/access-requests')
    expect(req[0].method).toBe('POST')
    expect(req[0].headers.get('authorization')).toBeNull()
    expect(await req[0].json()).toMatchObject({
      email: 'owner@example.com',
      expectedProductCount: 25,
    })
  })

  it('maps 400 details onto fields', async () => {
    respond(400, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'x',
        details: [{ path: 'phone', message: 'bad phone' }],
      },
    })
    const r = await submitAccessRequest(payload, createAnonymousClient('http://api.test'))
    expect(r).toMatchObject({ status: 'invalid', fields: { phone: 'bad phone' } })
  })

  it('reports 429 with the wait from Retry-After', async () => {
    respond(
      429,
      { error: { code: 'RATE_LIMITED', message: 'slow down' } },
      { 'retry-after': '1800' },
    )
    expect(await submitAccessRequest(payload, createAnonymousClient('http://api.test'))).toEqual({
      status: 'rate_limited',
      retryAfter: 1800,
    })
  })

  it('reports a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await submitAccessRequest(payload, createAnonymousClient('http://api.test'))).toEqual({
      status: 'network',
    })
  })

  it('reports other errors with the request id', async () => {
    respond(500, { error: { code: 'INTERNAL', message: 'boom' }, requestId: 'r1' })
    expect(await submitAccessRequest(payload, createAnonymousClient('http://api.test'))).toEqual({
      status: 'error',
      message: 'boom',
      requestId: 'r1',
    })
  })
})
