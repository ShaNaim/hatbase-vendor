import { describe, expect, it } from 'vitest'
import {
  emptyProductForm,
  formValuesOf,
  productFormSchema,
  toCreateBody,
  toPatchBody,
} from './product-form'
import type { ProductDetail } from './types'

const valid = { ...emptyProductForm, title: 'Clay Diya', price: '450.50' }
const issues = (simple: boolean, v: object) => {
  const r = productFormSchema(simple).safeParse(v)
  return r.success
    ? {}
    : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]))
}

describe('product form schema', () => {
  it('accepts a minimal simple product', () => {
    expect(productFormSchema(true).safeParse(valid).success).toBe(true)
  })
  it('asks for a title and a price', () => {
    expect(issues(true, { ...valid, title: ' ', price: '' })).toMatchObject({
      title: 'Enter a title.',
      price: expect.stringContaining('price'),
    })
  })
  it('refuses a third decimal, letters and a bad slug', () => {
    expect(issues(true, { ...valid, price: '1.234' }).price).toBeDefined()
    expect(issues(true, { ...valid, price: '12abc' }).price).toBeDefined()
    expect(issues(true, { ...valid, slug: 'Bad Slug' }).slug).toBeDefined()
    expect(issues(true, { ...valid, slug: 'good-slug-2' }).slug).toBeUndefined()
  })
  it('wants the compare-at price above the price', () => {
    expect(issues(true, { ...valid, compareAtPrice: '450' }).compareAtPrice).toMatch(/higher/)
    expect(issues(true, { ...valid, compareAtPrice: '500' }).compareAtPrice).toBeUndefined()
  })
  it('checks counts', () => {
    expect(issues(true, { ...valid, stock: '-1' }).stock).toBeDefined()
    expect(issues(true, { ...valid, weightGrams: '1.5' }).weightGrams).toBeDefined()
  })
  it('does not need a price when the product has options', () => {
    expect(productFormSchema(false).safeParse({ ...valid, price: '' }).success).toBe(true)
  })
})

describe('toCreateBody', () => {
  it('sends paisa as integers and nulls for empty optionals', () => {
    const body = toCreateBody(
      { ...valid, compareAtPrice: '600', stock: '12', tags: 'a, b', categoryIds: ['c1'] },
      false,
    )
    expect(body).toMatchObject({
      title: 'Clay Diya',
      price: 45050,
      compareAtPrice: 60000,
      costPrice: null,
      sku: null,
      stock: 12,
      lowStockThreshold: 5,
      weightGrams: null,
      tags: ['a', 'b'],
      categoryIds: ['c1'],
      status: 'draft',
      descriptionHtml: null,
    })
    expect('slug' in body).toBe(false)
    expect('translations' in body).toBe(false)
  })
  it('sends Bengali text only when the plan has languages and a field is filled', () => {
    const v = { ...valid, bnTitle: 'মাটির প্রদীপ' }
    expect(toCreateBody(v, true)).toMatchObject({ translations: { bn: { title: 'মাটির প্রদীপ' } } })
    expect('translations' in toCreateBody(v, false)).toBe(false)
    expect('translations' in toCreateBody(valid, true)).toBe(false)
  })
})

const product = (over: object = {}) =>
  ({
    id: 'p',
    title: 'Clay Diya',
    slug: 'clay-diya',
    status: 'draft',
    tags: ['x'],
    descriptionHtml: '<p>Hi</p>',
    seo: { title: 'T', description: null },
    translations: { bn: { title: 'প্রদীপ' } },
    price: 45050,
    compareAtPrice: null,
    costPrice: null,
    sku: 'DIYA',
    stock: 7,
    trackInventory: true,
    allowBackorder: false,
    weightGrams: 200,
    options: [],
    variants: [{ id: 'v', isDefault: true, barcode: null, lowStockThreshold: 3 }],
    categories: [{ id: 'c1' }],
    ...over,
  }) as unknown as ProductDetail

describe('form values and PATCH body', () => {
  it('fills the form from a product', () => {
    expect(formValuesOf(product())).toMatchObject({
      title: 'Clay Diya',
      price: '450.5'.replace('.5', '.50'),
      stock: '7',
      tags: 'x',
      categoryIds: ['c1'],
      bnTitle: 'প্রদীপ',
      seoTitle: 'T',
      lowStockThreshold: '3',
      weightGrams: '200',
    })
  })
  it('leaves stock out when it did not change', () => {
    const p = product()
    const body = toPatchBody(formValuesOf(p), p, true) as Record<string, unknown>
    expect('stock' in body).toBe(false)
    expect(body.price).toBe(45050)
    const changed = toPatchBody({ ...formValuesOf(p), stock: '9' }, p, true) as Record<
      string,
      unknown
    >
    expect(changed.stock).toBe(9)
  })
  it('sends no variant fields for a product with options', () => {
    const p = product({ options: [{ id: 'o' }], price: null, stock: null })
    const body = toPatchBody(formValuesOf(p), p, true) as Record<string, unknown>
    for (const k of ['price', 'stock', 'sku', 'compareAtPrice', 'weightGrams', 'trackInventory'])
      expect(k in body).toBe(false)
    expect(body.title).toBe('Clay Diya')
  })
  it('clears the Bengali text when its boxes are emptied, and keeps the rest of the map', () => {
    const p = product()
    const cleared = { ...formValuesOf(p), bnTitle: '', bnDescription: '' }
    expect(toPatchBody(cleared, p, true).translations).toEqual({})
    const two = product({ translations: { en: { title: 'Diya' }, bn: { title: 'প্রদীপ' } } })
    expect(toPatchBody(cleared, two, true).translations).toEqual({ en: { title: 'Diya' } })
    // A plan without Bengali hides the boxes, so the stored text is left alone.
    expect('translations' in toPatchBody(cleared, p, false)).toBe(false)
  })
  it('keeps the current slug when the box is emptied', () => {
    const p = product()
    expect((toPatchBody({ ...formValuesOf(p), slug: '' }, p, false) as { slug: string }).slug).toBe(
      'clay-diya',
    )
  })
})
