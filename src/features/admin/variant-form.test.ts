import { describe, expect, it } from 'vitest'
import { diffVariant, fieldsOf } from './product-logic'
import {
  variantFieldsOf,
  variantFormSchema,
  variantFormValues,
  newVariantSchema,
} from './variant-form'
import type { Variant } from './types'

const variant = {
  id: 'v',
  price: 45050,
  compareAtPrice: null,
  sku: 'S',
  barcode: null,
  weightGrams: 200,
  lowStockThreshold: 4,
  trackInventory: true,
  allowBackorder: false,
} as unknown as Variant

describe('variant form', () => {
  it('round-trips a variant without changing anything', () => {
    const values = variantFormValues(variant)
    expect(values.price).toBe('450.50')
    expect(variantFormSchema.safeParse(values).success).toBe(true)
    expect(diffVariant(fieldsOf(variant), variantFieldsOf(values))).toEqual({})
  })
  it('sends only what the person changed, as integers', () => {
    const values = {
      ...variantFormValues(variant),
      price: '500',
      compareAtPrice: '650.5',
      weightGrams: '',
    }
    expect(diffVariant(fieldsOf(variant), variantFieldsOf(values))).toEqual({
      price: 50000,
      compareAtPrice: 65050,
      weightGrams: null,
    })
  })
  it('explains bad input', () => {
    const r = variantFormSchema.safeParse({
      ...variantFormValues(variant),
      price: '1.234',
      compareAtPrice: '10',
      lowStockThreshold: 'x',
    })
    expect(r.success).toBe(false)
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0])
    expect(paths).toContain('price')
    expect(paths).toContain('lowStockThreshold')
    const cmp = variantFormSchema.safeParse({
      ...variantFormValues(variant),
      compareAtPrice: '100',
    })
    expect(cmp.success ? '' : cmp.error.issues[0]!.message).toMatch(/higher/)
  })
  it('needs a price for a new variant', () => {
    expect(newVariantSchema.safeParse({ price: '', sku: '' }).success).toBe(false)
    expect(newVariantSchema.safeParse({ price: '99', sku: '' }).success).toBe(true)
  })
})
