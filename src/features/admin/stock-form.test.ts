import { describe, expect, it } from 'vitest'
import { previewStock, stockSchema, toAdjustBody } from './stock-form'

const base = { mode: 'delta', amount: '5', reason: 'adjustment', note: '' } as const
const msg = (v: object) => {
  const r = stockSchema.safeParse(v)
  return r.success ? null : r.error.issues[0]!.message
}

describe('stock form', () => {
  it('accepts adding, removing and setting', () => {
    expect(msg(base)).toBeNull()
    expect(msg({ ...base, amount: '-3' })).toBeNull()
    expect(msg({ ...base, mode: 'set', amount: '0' })).toBeNull()
  })
  it('refuses nothing, zero change, fractions and a negative set', () => {
    expect(msg({ ...base, amount: '' })).toMatch(/whole number/)
    expect(msg({ ...base, amount: '0' })).toMatch(/Zero/)
    expect(msg({ ...base, amount: '1.5' })).toMatch(/whole number/)
    expect(msg({ ...base, mode: 'set', amount: '-1' })).toMatch(/zero or more/)
  })
  it('previews the result', () => {
    expect(previewStock(10, { mode: 'delta', amount: '-3' })).toBe(7)
    expect(previewStock(10, { mode: 'set', amount: '4' })).toBe(4)
    expect(previewStock(10, { mode: 'delta', amount: 'x' })).toBeNull()
  })
  it('builds the request with delta or set, never both', () => {
    expect(toAdjustBody('v1', { ...base, amount: '-3', note: 'Broken' })).toEqual({
      variantId: 'v1',
      reason: 'adjustment',
      note: 'Broken',
      delta: -3,
    })
    const set = toAdjustBody('v1', { ...base, mode: 'set', amount: '8' })
    expect(set).toEqual({ variantId: 'v1', reason: 'adjustment', set: 8 })
    expect('delta' in set).toBe(false)
  })
})
