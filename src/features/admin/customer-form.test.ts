import { describe, expect, it } from 'vitest'
import { customerSchema, needsDisableConfirm, parseTags, toCustomerPatch } from './customer-form'

describe('parseTags', () => {
  it('trims, drops empties and repeats', () => {
    expect(parseTags(' vip, gift buyer ,,VIP,')).toEqual(['vip', 'gift buyer'])
    expect(parseTags('')).toEqual([])
  })
})

describe('customerSchema', () => {
  const ok = {
    name: 'Rahim',
    tags: 'vip',
    note: '',
    acceptsMarketing: false,
    status: 'active' as const,
  }
  it('needs a name and limits tags and the note', () => {
    expect(customerSchema.safeParse(ok).success).toBe(true)
    expect(customerSchema.safeParse({ ...ok, name: ' ' }).success).toBe(false)
    expect(customerSchema.safeParse({ ...ok, tags: 'x'.repeat(41) }).success).toBe(false)
    expect(
      customerSchema.safeParse({
        ...ok,
        tags: Array.from({ length: 51 }, (_, i) => `t${i}`).join(','),
      }).success,
    ).toBe(false)
    expect(customerSchema.safeParse({ ...ok, note: 'x'.repeat(2001) }).success).toBe(false)
  })
  it('builds the patch, clearing an empty note with null', () => {
    expect(toCustomerPatch({ ...ok, tags: 'a, b', note: '  ' })).toEqual({
      name: 'Rahim',
      tags: ['a', 'b'],
      note: null,
      acceptsMarketing: false,
      status: 'active',
    })
  })
  it('asks before disabling, never before enabling', () => {
    expect(needsDisableConfirm('active', 'disabled')).toBe(true)
    expect(needsDisableConfirm('disabled', 'active')).toBe(false)
    expect(needsDisableConfirm('active', 'active')).toBe(false)
  })
})
