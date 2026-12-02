import { describe, expect, it } from 'vitest'
import { HaatbaseError, MissingKeyError } from '@/lib/haatbase/errors'
import { toCatalogError } from './errors'

const err = (status: number, code: string, extra: Partial<{ retryAfter: number }> = {}) =>
  new HaatbaseError({ status, code, message: code, ...extra })

describe('toCatalogError', () => {
  it('maps a missing key to not_connected', () => {
    expect(toCatalogError(new MissingKeyError('X'))).toEqual({
      kind: 'not_connected',
      reason: 'missing_key',
    })
  })

  it.each(['INVALID_API_KEY', 'MISSING_API_KEY', 'SECRET_KEY_NOT_ALLOWED', 'ORIGIN_NOT_ALLOWED'])(
    'maps %s to not_connected',
    (code) => {
      expect(toCatalogError(err(code === 'INVALID_API_KEY' ? 401 : 403, code))).toEqual({
        kind: 'not_connected',
        reason: 'invalid_key',
      })
    },
  )

  it('maps suspended and maintenance to their own screens', () => {
    expect(toCatalogError(err(403, 'TENANT_SUSPENDED')).kind).toBe('suspended')
    expect(toCatalogError(err(503, 'STORE_MAINTENANCE')).kind).toBe('maintenance')
  })

  it('maps 404 to not_found and 400 to bad_request', () => {
    expect(toCatalogError(err(404, 'NOT_FOUND')).kind).toBe('not_found')
    expect(toCatalogError(err(400, 'VALIDATION_ERROR')).kind).toBe('bad_request')
  })

  it('keeps Retry-After on 429', () => {
    expect(toCatalogError(err(429, 'RATE_LIMITED', { retryAfter: 12 }))).toEqual({
      kind: 'rate_limited',
      retryAfter: 12,
    })
  })

  it('maps network failures, 5xx and odd bodies to unavailable', () => {
    expect(toCatalogError(err(0, HaatbaseError.NETWORK)).kind).toBe('unavailable')
    expect(toCatalogError(err(502, HaatbaseError.NON_JSON)).kind).toBe('unavailable')
    expect(toCatalogError(err(500, 'INTERNAL')).kind).toBe('unavailable')
    expect(toCatalogError(new TypeError('boom')).kind).toBe('unavailable')
  })
})
