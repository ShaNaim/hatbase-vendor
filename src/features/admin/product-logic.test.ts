import { describe, expect, it } from 'vitest'
import {
  buildOptions,
  diffVariant,
  fieldsOf,
  mediaPayload,
  missingCombinations,
  moveItem,
  parseTags,
  pickOptionValueIds,
  priceRange,
  slugify,
  variantLabel,
  variantsLostByOptions,
  imagesOf,
} from './product-logic'
import type { ProductDetail, Variant } from './types'

const variant = (over: Partial<Variant> = {}): Variant =>
  ({
    id: 'v1',
    title: 'Small',
    sku: 'S-1',
    barcode: null,
    price: 12000,
    compareAtPrice: null,
    costPrice: null,
    stock: 3,
    lowStockThreshold: 5,
    trackInventory: true,
    allowBackorder: false,
    weightGrams: null,
    imageMediaId: null,
    position: 0,
    isDefault: false,
    optionValues: [{ optionId: 'o1', optionName: 'Size', valueId: 'a', value: 'Small' }],
    createdAt: '',
    updatedAt: '',
    ...over,
  }) as Variant

describe('slugify', () => {
  it.each([
    ['Clay Diya (Set of 6)!', 'clay-diya-set-of-6'],
    ['  Café  Mug ', 'cafe-mug'],
    ['মাটির প্রদীপ', ''],
    ['A--B', 'a-b'],
  ])('%s -> %s', (t, s) => expect(slugify(t)).toBe(s))
  it('stays within 80 characters and never ends in a dash', () => {
    const s = slugify(`${'a'.repeat(79)} b`)
    expect(s.length).toBeLessThanOrEqual(80)
    expect(s.endsWith('-')).toBe(false)
  })
})

describe('buildOptions', () => {
  it('trims, drops empty rows and repeated values', () => {
    const r = buildOptions([
      { name: ' Size ', values: 'S, M,, s ,L' },
      { name: '', values: '' },
    ])
    expect(r).toEqual({
      ok: true,
      options: [{ name: 'Size', values: ['S', 'M', 'L'] }],
      variantCount: 3,
    })
  })
  it('counts the product of the values', () => {
    const r = buildOptions([
      { name: 'Size', values: 'S,M' },
      { name: 'Colour', values: 'Red,Blue,Green' },
    ])
    expect(r.ok && r.variantCount).toBe(6)
  })
  it('means one default variant when there are no options', () => {
    expect(buildOptions([])).toEqual({ ok: true, options: [], variantCount: 1 })
  })
  it('explains what is wrong', () => {
    expect(buildOptions([{ name: '', values: 'S' }])).toMatchObject({ ok: false })
    expect(buildOptions([{ name: 'Size', values: '' }])).toMatchObject({ ok: false })
    expect(
      buildOptions([
        { name: 'Size', values: 'S' },
        { name: 'size', values: 'M' },
      ]),
    ).toMatchObject({ ok: false, error: expect.stringContaining('two options') })
    expect(buildOptions([1, 2, 3, 4].map((n) => ({ name: `O${n}`, values: 'x' })))).toMatchObject({
      ok: false,
      error: expect.stringContaining('at most 3'),
    })
    expect(
      buildOptions([
        { name: 'N', values: Array.from({ length: 51 }, (_, i) => `v${i}`).join(',') },
      ]),
    ).toMatchObject({ ok: false })
    const big = ['a', 'b', 'c'].map((n) => ({
      name: n,
      values: Array.from({ length: 10 }, (_, i) => `v${i}`).join(','),
    }))
    expect(buildOptions(big)).toMatchObject({ ok: false, error: expect.stringContaining('1000') })
  })
})

describe('variantsLostByOptions', () => {
  const vs = [
    variant({
      id: 'a',
      optionValues: [{ optionId: 'o', optionName: 'Size', valueId: '1', value: 'Small' }],
    }),
    variant({
      id: 'b',
      optionValues: [{ optionId: 'o', optionName: 'Size', valueId: '2', value: 'Large' }],
    }),
  ]
  it('counts variants whose value is removed', () => {
    expect(variantsLostByOptions(vs, [{ name: 'Size', values: ['Small'] }])).toBe(1)
    expect(variantsLostByOptions(vs, [{ name: 'size', values: ['small', 'large'] }])).toBe(0)
  })
  it('counts all when an option is added (the combinations change)', () => {
    expect(
      variantsLostByOptions(vs, [
        { name: 'Size', values: ['Small', 'Large'] },
        { name: 'Colour', values: ['Red'] },
      ]),
    ).toBe(2)
  })
  it('loses nothing from a product with only the hidden default', () => {
    expect(
      variantsLostByOptions(
        [variant({ isDefault: true, optionValues: [] })],
        [{ name: 'Size', values: ['S'] }],
      ),
    ).toBe(0)
  })
})

describe('variant helpers', () => {
  it('labels', () => {
    expect(variantLabel(variant())).toBe('Small')
    expect(variantLabel(variant({ isDefault: true, optionValues: [] }))).toBe('Default')
    expect(
      variantLabel(
        variant({
          optionValues: [
            { optionId: 'o1', optionName: 'Size', valueId: 'a', value: 'Small' },
            { optionId: 'o2', optionName: 'Colour', valueId: 'b', value: 'Red' },
          ],
        }),
      ),
    ).toBe('Small / Red')
  })
  it('diffs only what changed', () => {
    const before = fieldsOf(variant())
    expect(diffVariant(before, { ...before })).toEqual({})
    expect(diffVariant(before, { ...before, price: 15000, sku: null })).toEqual({
      price: 15000,
      sku: null,
    })
  })
  it('needs one value per option', () => {
    const product = { options: [{ id: 'o1' }, { id: 'o2' }] } as unknown as ProductDetail
    expect(pickOptionValueIds(product, { o1: 'a', o2: 'b' })).toEqual(['a', 'b'])
    expect(pickOptionValueIds(product, { o1: 'a' })).toBeNull()
  })
  it('counts missing combinations', () => {
    const product = {
      options: [{ values: ['a', 'b'] }, { values: ['x', 'y'] }],
      variants: [variant(), variant({ id: 'z' })],
    } as unknown as ProductDetail
    expect(missingCombinations(product)).toBe(2)
  })
})

describe('images', () => {
  it('moves items', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b'])
    expect(moveItem(['a', 'b'], -1, 0)).toEqual(['a', 'b'])
  })
  it('builds the PUT media body with positions and empty alt as null', () => {
    expect(
      mediaPayload([
        { mediaId: 'm1', variantId: null, alt: ' A diya ' },
        { mediaId: 'm2', variantId: 'v', alt: '  ' },
      ]),
    ).toEqual([
      { mediaId: 'm1', variantId: null, alt: 'A diya', position: 0 },
      { mediaId: 'm2', variantId: 'v', alt: null, position: 1 },
    ])
  })
  it('reads the images of a product in position order', () => {
    const p = {
      media: [
        { mediaId: 'b', variantId: null, alt: null, position: 1 },
        { mediaId: 'a', variantId: 'v', alt: 'x', position: 0 },
      ],
    } as unknown as ProductDetail
    expect(imagesOf(p).map((i) => i.mediaId)).toEqual(['a', 'b'])
  })
})

describe('misc', () => {
  it('formats a range', () => {
    const f = (n: number) => `T${n}`
    expect(priceRange(1, 1, f)).toBe('T1')
    expect(priceRange(1, 2, f)).toBe('T1 to T2')
  })
  it('parses tags', () => {
    expect(parseTags(' a, B,,a ,b')).toEqual(['a', 'B'])
    expect(parseTags('x'.repeat(50))[0]).toHaveLength(40)
  })
})
