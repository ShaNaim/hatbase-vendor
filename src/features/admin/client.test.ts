import { describe, expect, it, vi } from 'vitest'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { buildPath, createStaffClient, loginUrl } from './client'
import { describeError } from './errors'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('buildPath', () => {
  it('adds only set query values', () => {
    expect(buildPath('products', { status: 'active', q: '', cursor: undefined, limit: 20 })).toBe(
      '/admin/api/products?status=active&limit=20',
    )
    expect(buildPath('/media', undefined)).toBe('/admin/api/media')
  })
  it('encodes values', () => {
    expect(buildPath('products', { q: 'a&b c' })).toBe('/admin/api/products?q=a%26b+c')
  })
})

describe('staff client', () => {
  it('sends JSON with credentials and returns the answer', async () => {
    const f = vi.fn(async () => json({ data: { id: 'x' } }, 201))
    const c = createStaffClient({ fetch: f as unknown as typeof fetch })
    const out = await c.post<{ data: { id: string } }>(
      'products',
      { title: 'Diya' },
      { idempotencyKey: 'key-12345678' },
    )
    expect(out.data.id).toBe('x')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/admin/api/products')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(init.body).toBe('{"title":"Diya"}')
    expect((init.headers as Record<string, string>)['idempotency-key']).toBe('key-12345678')
  })

  it('returns undefined for 204', async () => {
    const c = createStaffClient({
      fetch: (async () => new Response(null, { status: 204 })) as typeof fetch,
    })
    expect(await c.delete('products/x')).toBeUndefined()
  })

  it('throws the API error with its code, status and details', async () => {
    const c = createStaffClient({
      fetch: (async () =>
        json(
          {
            error: {
              code: 'PLAN_LIMIT_REACHED',
              message: 'Limit',
              details: { key: 'products.max' },
            },
          },
          402,
        )) as typeof fetch,
    })
    const err = await c.get('products').catch((e: unknown) => e as HaatbaseError)
    expect(err).toBeInstanceOf(HaatbaseError)
    expect(err).toMatchObject({ status: 402, code: 'PLAN_LIMIT_REACHED' })
  })

  it('goes to sign-in on 401 and throws SESSION_EXPIRED', async () => {
    const onExpired = vi.fn()
    const c = createStaffClient({
      fetch: (async () =>
        json({ error: { code: 'SESSION_EXPIRED', message: 'x' } }, 401)) as typeof fetch,
      onExpired,
    })
    const err = (await c.get('products').catch((e: unknown) => e)) as HaatbaseError
    expect(onExpired).toHaveBeenCalledOnce()
    expect(err.code).toBe('SESSION_EXPIRED')
  })

  it('wraps a network failure', async () => {
    const c = createStaffClient({
      fetch: (async () => Promise.reject(new TypeError('x'))) as typeof fetch,
    })
    expect(await c.get('products').catch((e) => e)).toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    })
  })

  it('tolerates a non-JSON error page', async () => {
    const c = createStaffClient({
      fetch: (async () => new Response('<html>', { status: 502 })) as typeof fetch,
    })
    expect(await c.get('products').catch((e) => e)).toMatchObject({
      code: 'NON_JSON_RESPONSE',
      status: 502,
    })
  })
})

describe('loginUrl', () => {
  it('returns to the page the person was on', () => {
    expect(loginUrl('/admin/products?status=active')).toBe(
      '/admin/login?reason=expired&next=%2Fadmin%2Fproducts%3Fstatus%3Dactive',
    )
  })
})

describe('describeError', () => {
  const err = (status: number, code: string, details?: unknown, message = 'msg') =>
    new HaatbaseError({ status, code, message, details })
  it('names the plan limit', () => {
    const p = describeError(err(402, 'PLAN_LIMIT_REACHED', { key: 'images.per_product.max' }))
    expect(p.kind).toBe('plan_limit')
    expect(p.title).toContain('images per product')
    expect(
      describeError(err(402, 'PLAN_LIMIT_REACHED', { key: 'products.max', limit: 10, usage: 10 }))
        .title,
    ).toBe("Your plan's limit for products (10) is reached.")
  })
  it('finds a limit key in the message when details lack it', () => {
    expect(
      describeError(err(402, 'PLAN_LIMIT_REACHED', undefined, 'Limit products.max reached')).title,
    ).toContain('products')
  })
  it('explains a missing feature', () => {
    const p = describeError(err(403, 'FEATURE_NOT_IN_PLAN', { key: 'bulk_import.enabled' }))
    expect(p).toMatchObject({ kind: 'feature' })
    expect(p.title).toMatch(/^CSV import/)
  })
  it('is polite about permissions, stock and rate limits', () => {
    expect(describeError(err(403, 'FORBIDDEN')).kind).toBe('permission')
    expect(describeError(err(409, 'INSUFFICIENT_STOCK')).title).toMatch(/below zero/)
    expect(
      describeError(
        new HaatbaseError({ status: 429, code: 'RATE_LIMITED', message: 'x', retryAfter: 9 }),
      ).body,
    ).toContain('9 seconds')
  })
  it('handles non-API errors', () => {
    expect(describeError(new Error('boom')).title).toBe('Something went wrong.')
  })
})
