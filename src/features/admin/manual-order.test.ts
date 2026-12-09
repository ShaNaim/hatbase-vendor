import { describe, expect, it } from 'vitest'
import {
  MAX_LINES,
  addLine,
  emptyManualOrder,
  manualOrderSchema,
  overStock,
  removeLine,
  setQuantity,
  toManualOrderBody,
  type ManualOrderValues,
  type OrderLine,
} from './manual-order'

const variant = (id: string, over = {}) => ({
  variantId: id,
  productTitle: 'Diya',
  variantTitle: 'Large',
  sku: null,
  unitPrice: 45_000,
  stock: 3,
  trackInventory: true,
  ...over,
})

describe('lines', () => {
  it('adding the same variant again raises the quantity', () => {
    let lines: OrderLine[] = addLine([], variant('a'))
    lines = addLine(lines, variant('a'))
    lines = addLine(lines, variant('b'))
    expect(lines.map((l) => [l.variantId, l.quantity])).toEqual([
      ['a', 2],
      ['b', 1],
    ])
  })
  it('takes whole quantities from 1 and ignores the rest', () => {
    const lines = addLine([], variant('a'))
    expect(setQuantity(lines, 'a', '5')[0]?.quantity).toBe(5)
    expect(setQuantity(lines, 'a', '০৭')[0]?.quantity).toBe(7)
    for (const bad of ['0', '-1', '1.5', '', 'x', '1000'])
      expect(setQuantity(lines, 'a', bad)[0]?.quantity, bad).toBe(1)
  })
  it('removes a line and warns when stock is short', () => {
    const lines = setQuantity(
      addLine(addLine([], variant('a')), variant('b', { trackInventory: false })),
      'a',
      '4',
    )
    expect(overStock(lines[0] as OrderLine)).toBe(true)
    expect(overStock(setQuantity(lines, 'b', '99')[1] as OrderLine)).toBe(false)
    expect(removeLine(lines, 'a').map((l) => l.variantId)).toEqual(['b'])
  })
  it('stops at the most lines the order takes', () => {
    let lines: OrderLine[] = []
    for (let i = 0; i < MAX_LINES + 5; i++) lines = addLine(lines, variant(`v${i}`))
    expect(lines).toHaveLength(MAX_LINES)
  })
})

const valid: ManualOrderValues = {
  ...emptyManualOrder,
  phone: '01712345678',
  name: 'Rahim Uddin',
  line1: 'House 12, Road 3',
  district: 'Dhaka',
  shipping: 'rate-1',
}
const errors = (v: ManualOrderValues) =>
  Object.fromEntries(
    (manualOrderSchema.safeParse(v).error?.issues ?? []).map((i) => [String(i.path[0]), i.message]),
  )

describe('manualOrderSchema', () => {
  it('accepts a complete order', () => {
    expect(manualOrderSchema.safeParse(valid).success).toBe(true)
  })
  it('names each missing piece', () => {
    expect(Object.keys(errors(emptyManualOrder)).sort()).toEqual([
      'district',
      'line1',
      'name',
      'phone',
      'shipping',
    ])
    expect(errors({ ...valid, phone: '123' }).phone).toBeTruthy()
    expect(errors({ ...valid, email: 'nope' }).email).toBeTruthy()
    expect(errors({ ...valid, postalCode: '12' }).postalCode).toBeTruthy()
    expect(errors({ ...valid, district: 'Atlantis' }).district).toBeTruthy()
    expect(errors({ ...valid, couponCode: 'a b' }).couponCode).toBeTruthy()
  })
  it('a hand-typed shipping charge needs taka', () => {
    expect(errors({ ...valid, shipping: 'manual', shippingAmount: '' }).shippingAmount).toBeTruthy()
    expect(
      errors({ ...valid, shipping: 'manual', shippingAmount: '60.555' }).shippingAmount,
    ).toBeTruthy()
    expect(errors({ ...valid, shipping: 'manual', shippingAmount: '0' })).toEqual({})
  })
})

describe('toManualOrderBody', () => {
  const lines = setQuantity(addLine([], variant('a')), 'a', '2')
  it('builds a cash on delivery guest order with an E.164 phone', () => {
    expect(
      toManualOrderBody(
        { ...valid, email: 'r@x.example', couponCode: 'EID10', postalCode: '১২০৫' },
        lines,
      ),
    ).toEqual({
      items: [{ variantId: 'a', quantity: 2 }],
      contact: { phone: '+8801712345678', email: 'r@x.example' },
      shippingAddress: {
        name: 'Rahim Uddin',
        phone: '+8801712345678',
        line1: 'House 12, Road 3',
        district: 'Dhaka',
        postalCode: '1205',
        country: 'BD',
      },
      shippingRateId: 'rate-1',
      paymentMethod: 'cod',
      couponCode: 'EID10',
      whatsappOptIn: false,
    })
  })
  it('sends a typed shipping charge as paisa instead of a rate', () => {
    const body = toManualOrderBody({ ...valid, shipping: 'manual', shippingAmount: '60.50' }, lines)
    expect(body).toMatchObject({ shippingAmount: 6050 })
    expect(body).not.toHaveProperty('shippingRateId')
  })
  it('refuses to build without lines or with a bad phone', () => {
    expect(toManualOrderBody(valid, [])).toBeNull()
    expect(toManualOrderBody({ ...valid, phone: 'x' }, lines)).toBeNull()
  })
})
