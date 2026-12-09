import { describe, expect, it } from 'vitest'
import {
  bpsToInput,
  couponFormValues,
  couponSchema,
  describeDiscount,
  emptyCouponForm,
  isoToLocal,
  localToIso,
  parsePercent,
  toCouponBody,
  type CouponFormValues,
} from './coupon-form'
import type { CouponRow } from './types'

const base = (over: Partial<CouponFormValues> = {}): CouponFormValues => ({
  ...emptyCouponForm,
  code: 'EID10',
  percent: '10',
  ...over,
})
const issues = (v: CouponFormValues) =>
  Object.fromEntries(
    (couponSchema.safeParse(v).error?.issues ?? []).map((i) => [String(i.path[0]), i.message]),
  )

describe('percent and money', () => {
  it('turns a percentage into basis points with digits only', () => {
    expect(parsePercent('10')).toBe(1000)
    expect(parsePercent('12.5')).toBe(1250)
    expect(parsePercent('0.01')).toBe(1)
    expect(parsePercent('100')).toBe(10_000)
    expect(parsePercent('7.07%')).toBe(707)
  })
  it('refuses 0, above 100, three decimals and text', () => {
    for (const bad of ['', '0', '100.01', '101', '1.234', '-5', 'ten'])
      expect(parsePercent(bad), bad).toBeNull()
  })
  it('shows basis points back as typed', () => {
    expect([1000, 1250, 1, 10_000, 707].map(bpsToInput)).toEqual([
      '10',
      '12.5',
      '0.01',
      '100',
      '7.07',
    ])
  })
})

describe('dates', () => {
  it('reads a local time as Bangladesh time and back', () => {
    expect(localToIso('2026-12-09T18:30')).toBe('2026-12-09T18:30:00+06:00')
    expect(isoToLocal('2026-12-09T12:30:00.000Z')).toBe('2026-12-09T18:30')
    expect(isoToLocal(null)).toBe('')
    expect(localToIso('tomorrow')).toBeNull()
  })
})

describe('couponSchema', () => {
  it('accepts a simple percentage coupon', () => {
    expect(couponSchema.safeParse(base()).success).toBe(true)
  })
  it('checks the code the way the API does', () => {
    expect(issues(base({ code: 'ab' })).code).toBeTruthy()
    expect(issues(base({ code: 'has space' })).code).toBeTruthy()
    expect(issues(base({ code: 'A'.repeat(41) })).code).toBeTruthy()
    expect(issues(base({ code: 'eid_10-OK' })).code).toBeUndefined()
  })
  it('needs a value that fits the type', () => {
    expect(issues(base({ percent: '' })).percent).toBeTruthy()
    expect(issues(base({ percent: '150' })).percent).toBeTruthy()
    expect(issues(base({ type: 'fixed', amount: '' })).amount).toBeTruthy()
    expect(issues(base({ type: 'fixed', amount: '0' })).amount).toBeTruthy()
    expect(issues(base({ type: 'fixed', amount: '99.50' })).amount).toBeUndefined()
    expect(issues(base({ type: 'free_shipping', percent: '' }))).toEqual({})
  })
  it('limits are whole numbers from 1, or empty', () => {
    expect(issues(base({ usageLimit: '0' })).usageLimit).toBeTruthy()
    expect(issues(base({ usageLimit: '1.5' })).usageLimit).toBeTruthy()
    expect(issues(base({ perCustomerLimit: '2000000' })).perCustomerLimit).toBeTruthy()
    expect(issues(base({ usageLimit: '100', perCustomerLimit: '1' }))).toEqual({})
  })
  it('money fields take taka with two decimals at most', () => {
    expect(issues(base({ minSubtotal: '500.999' })).minSubtotal).toBeTruthy()
    expect(issues(base({ maxDiscount: '0' })).maxDiscount).toBeTruthy()
    expect(issues(base({ minSubtotal: '500', maxDiscount: '200' }))).toEqual({})
  })
  it('the end must come after the start', () => {
    expect(
      issues(base({ startsAt: '2026-12-10T10:00', endsAt: '2026-12-10T09:00' })).endsAt,
    ).toBeTruthy()
    expect(issues(base({ startsAt: '2026-12-10T10:00', endsAt: '2026-12-11T09:00' }))).toEqual({})
  })
  it('products and categories need a choice, and at most 100', () => {
    expect(issues(base({ appliesTo: 'products' })).productIds).toBeTruthy()
    expect(issues(base({ appliesTo: 'categories' })).categoryIds).toBeTruthy()
    const many = Array.from({ length: 101 }, (_, i) => `id-${i}`)
    expect(issues(base({ appliesTo: 'products', productIds: many })).productIds).toBeTruthy()
    expect(issues(base({ appliesTo: 'categories', categoryIds: ['c1'] }))).toEqual({})
  })
})

describe('toCouponBody', () => {
  it('sends basis points, paisa, ISO times and nulls for empty limits', () => {
    expect(
      toCouponBody(
        base({
          percent: '12.5',
          minSubtotal: '500',
          maxDiscount: '1,000.50',
          startsAt: '2026-12-10T00:00',
          endsAt: '2026-12-31T23:59',
          usageLimit: '100',
        }),
      ),
    ).toEqual({
      code: 'EID10',
      type: 'percentage',
      value: 1250,
      minSubtotal: 50_000,
      maxDiscount: 100_050,
      startsAt: '2026-12-10T00:00:00+06:00',
      endsAt: '2026-12-31T23:59:00+06:00',
      usageLimit: 100,
      perCustomerLimit: null,
      appliesTo: 'all',
      productIds: [],
      categoryIds: [],
      status: 'active',
    })
  })
  it('clears what does not fit the type', () => {
    const fixed = toCouponBody(
      base({ type: 'fixed', amount: '100', percent: '10', maxDiscount: '50' }),
    )
    expect(fixed).toMatchObject({ type: 'fixed', value: 10_000, maxDiscount: null })
    const free = toCouponBody(base({ type: 'free_shipping' }))
    expect(free).toMatchObject({ value: 0, maxDiscount: null })
  })
  it('keeps only the chosen kind of reference', () => {
    const body = toCouponBody(
      base({ appliesTo: 'products', productIds: ['p'], categoryIds: ['c'] }),
    )
    expect(body).toMatchObject({ productIds: ['p'], categoryIds: [] })
  })
})

describe('couponFormValues and describeDiscount', () => {
  const row: CouponRow = {
    id: 'i',
    code: 'FIX',
    type: 'fixed',
    value: 12_050,
    minSubtotal: 50_000,
    maxDiscount: null,
    startsAt: null,
    endsAt: '2026-12-31T17:59:00.000Z',
    usageLimit: null,
    perCustomerLimit: 1,
    usedCount: 3,
    appliesTo: 'all',
    productIds: [],
    categoryIds: [],
    status: 'disabled',
    createdAt: '',
    updatedAt: '',
  }
  it('round trips through the form', () => {
    const v = couponFormValues(row)
    expect(v).toMatchObject({
      amount: '120.50',
      minSubtotal: '500',
      endsAt: '2026-12-31T23:59',
      perCustomerLimit: '1',
      status: 'disabled',
    })
    expect(toCouponBody(v)).toMatchObject({
      value: 12_050,
      minSubtotal: 50_000,
      perCustomerLimit: 1,
    })
  })
  it('describes the discount', () => {
    const money = (p: number) => `৳${p / 100}`
    expect(describeDiscount(row, money)).toBe('৳120.5 off')
    expect(describeDiscount({ type: 'percentage', value: 1000 }, money)).toBe('10% off')
    expect(describeDiscount({ type: 'free_shipping', value: 0 }, money)).toBe('Free shipping')
  })
})
