import { describe, expect, it } from 'vitest'
import { groupHours } from './hours'
import { largestUrl, srcSet } from './image'
import { breadcrumbJsonLd, paisaToDecimal, productJsonLd, toJsonLd } from './jsonld'
import { localise } from './localise'
import { priceView, variantPriceView } from './price'
import { sanitizeLocalisedBody, sanitizeStoreHtml } from './sanitize'
import {
  chooseValue,
  initialVariant,
  selectionOf,
  valueStatus,
  type PickableVariant,
  type VariantOption,
} from './variants'
import { hrefWith, isFiltered, parseFilters, serialiseFilters, toApiQuery } from './filters'
import { mailtoLink, safeExternalUrl, telLink, whatsappLink } from '@/lib/safe-url'

describe('localise', () => {
  const tr = { bn: { title: 'নকশি', empty: ' ' } }
  it('uses the translation in bn', () => {
    expect(localise(tr, 'bn', 'title', 'Nakshi')).toEqual({ text: 'নকশি', lang: undefined })
  })
  it('falls back to English with lang=en in bn', () => {
    expect(localise(tr, 'bn', 'missing', 'Base')).toEqual({ text: 'Base', lang: 'en' })
    expect(localise(tr, 'bn', 'empty', 'Base')?.lang).toBe('en')
    expect(localise(undefined, 'bn', 'title', 'Base')?.lang).toBe('en')
  })
  it('ignores translations in en and never tags English as foreign', () => {
    expect(localise(tr, 'en', 'title', 'Nakshi')).toEqual({ text: 'Nakshi', lang: undefined })
  })
  it('returns null when there is nothing to show', () => {
    expect(localise(tr, 'bn', 'x', null)).toBeNull()
    expect(localise(tr, 'en', 'x', '  ')).toBeNull()
  })
})

describe('priceView', () => {
  it('shows a single price and a lower-than-compare old price', () => {
    expect(priceView({ minPrice: 320000, maxPrice: 320000, compareAtPrice: 380000 }, 'en')).toEqual(
      {
        text: '৳3,200',
        from: false,
        compareAt: '৳3,800',
      },
    )
  })
  it('shows "from" for a range and no compare-at price', () => {
    const v = priceView({ minPrice: 45000, maxPrice: 95000, compareAtPrice: 99000 }, 'bn')
    expect(v).toEqual({ text: '৳৪৫০', from: true, compareAt: null })
  })
  it('ignores a compare-at price that is not higher', () => {
    expect(
      priceView({ minPrice: 100, maxPrice: 100, compareAtPrice: 100 }, 'en').compareAt,
    ).toBeNull()
    expect(variantPriceView({ price: 5050, compareAtPrice: null }, 'en').text).toBe('৳50.50')
  })
})

const opts: VariantOption[] = [
  {
    id: 'size',
    name: 'Size',
    values: [
      { id: 's', value: 'S' },
      { id: 'm', value: 'M' },
    ],
  },
  {
    id: 'col',
    name: 'Colour',
    values: [
      { id: 'r', value: 'Red' },
      { id: 'b', value: 'Blue' },
    ],
  },
]
const v = (id: string, ids: string[], inStock: boolean): PickableVariant => ({
  id,
  inStock,
  isDefault: false,
  optionValueIds: ids,
})
// S/Red in stock, S/Blue sold out, M/Red in stock, M/Blue does not exist.
const variants = [v('1', ['s', 'r'], true), v('2', ['s', 'b'], false), v('3', ['m', 'r'], true)]

describe('variant selection', () => {
  it('starts from ?variant, else the first in stock, else the first', () => {
    expect(initialVariant(variants, '2')?.id).toBe('2')
    expect(initialVariant(variants, 'nope')?.id).toBe('1')
    expect(initialVariant([v('x', [], false)], undefined)?.id).toBe('x')
    expect(initialVariant([], undefined)).toBeUndefined()
  })
  it('reads the selection of a variant', () => {
    expect(selectionOf(opts, variants[0])).toEqual({ size: 's', col: 'r' })
  })
  it('marks values available, sold out or unavailable', () => {
    const sel = { size: 's', col: 'r' }
    expect(valueStatus(variants, sel, 'col', 'r')).toBe('available')
    expect(valueStatus(variants, sel, 'col', 'b')).toBe('sold_out')
    expect(valueStatus(variants, { size: 'm', col: 'r' }, 'col', 'b')).toBe('unavailable')
  })
  it('reaches every variant even when few combinations exist', () => {
    const sparse = [v('sr', ['s', 'r'], true), v('mb', ['m', 'b'], true)]
    const start = { size: 's', col: 'r' }
    expect(valueStatus(sparse, start, 'size', 'm')).toBe('unavailable')
    expect(chooseValue(sparse, start, 'size', 'm')?.id).toBe('mb')
    expect(chooseValue(sparse, start, 'col', 'b')?.id).toBe('mb')
  })
  it('chooses the variant for a changed value, or none when no variant has it', () => {
    expect(chooseValue(variants, { size: 's', col: 'r' }, 'size', 'm')?.id).toBe('3')
    expect(chooseValue(variants, { size: 'm', col: 'r' }, 'col', 'zzz')).toBeUndefined()
  })
})

describe('filters', () => {
  const opt = { sorts: ['newest', 'price_asc', 'price_desc', 'title'] as const }
  it('parses valid params', () => {
    const f = parseFilters(
      {
        min: '500',
        max: '2000',
        stock: '1',
        sort: 'price_asc',
        category: 'clay',
        cursor: 'abc_1-2',
      },
      opt,
    )
    expect(f).toMatchObject({
      minTaka: 500,
      maxTaka: 2000,
      inStock: true,
      sort: 'price_asc',
      category: 'clay',
      cursor: 'abc_1-2',
    })
  })
  it('ignores invalid params instead of failing', () => {
    const f = parseFilters(
      { min: '-5', max: '1e3', stock: 'yes', sort: 'DROP', category: '../x', cursor: '<script>' },
      opt,
    )
    expect(f).toEqual({
      category: undefined,
      minTaka: undefined,
      maxTaka: undefined,
      inStock: false,
      sort: undefined,
      cursor: undefined,
      q: undefined,
    })
    expect(isFiltered(f)).toBe(false)
  })
  it('drops a max below the min, takes the first of repeated params, and checks categories', () => {
    const f = parseFilters(
      { min: '900', max: '100', sort: ['title', 'newest'], category: 'nope' },
      {
        ...opt,
        categorySlugs: new Set(['clay']),
      },
    )
    expect(f.maxTaka).toBeUndefined()
    expect(f.sort).toBe('title')
    expect(f.category).toBeUndefined()
  })
  it('trims and caps the search text', () => {
    expect(parseFilters({ q: '  a   b  ' }, opt).q).toBe('a b')
    expect(parseFilters({ q: 'x'.repeat(500) }, opt).q).toHaveLength(100)
  })
  it('serialises without defaults and round-trips', () => {
    const f = parseFilters({ min: '10', stock: '1', sort: 'newest', cursor: 'c1' }, opt)
    const query = serialiseFilters(f, 'newest')
    expect(query).toBe('min=10&stock=1&cursor=c1')
    expect(hrefWith('/en/shop', query)).toBe('/en/shop?min=10&stock=1&cursor=c1')
    expect(hrefWith('/en/shop', '')).toBe('/en/shop')
    expect(parseFilters(Object.fromEntries(new URLSearchParams(query)), opt)).toMatchObject({
      minTaka: 10,
      inStock: true,
      cursor: 'c1',
    })
  })
  it('builds the API query with paisa', () => {
    const f = parseFilters({ min: '500', max: '2000', stock: '1' }, opt)
    expect(toApiQuery(f, { defaultSort: 'newest', collection: 'featured' })).toEqual({
      collection: 'featured',
      minPrice: 50000,
      maxPrice: 200000,
      inStock: 'true',
      sort: 'newest',
      limit: 24,
    })
  })
})

describe('sanitizer', () => {
  it('removes scripts, handlers, styles and javascript: links', () => {
    const out = sanitizeStoreHtml(
      '<p onclick="x()">Hi</p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><iframe src="//e"></iframe><style>p{}</style>',
    )
    expect(out).not.toMatch(/script|onclick|onerror|javascript:|iframe|style|<img/i)
    expect(out).toContain('<p>Hi</p>')
  })
  it('keeps safe links and adds rel', () => {
    const out = sanitizeStoreHtml(
      '<a href="https://example.com/a" target="_blank">ok</a><a href="data:text/html,x">d</a>',
    )
    expect(out).toContain('href="https://example.com/a"')
    expect(out).toContain('rel="noopener noreferrer"')
    expect(out).not.toContain('target=')
    expect(out).not.toContain('data:')
  })
  it('keeps structure and demotes h1', () => {
    expect(sanitizeStoreHtml('<h1>T</h1><ul><li>a</li></ul>')).toBe('<h2>T</h2><ul><li>a</li></ul>')
    expect(sanitizeStoreHtml(null)).toBe('')
  })
  it('turns plain translated text into escaped paragraphs', () => {
    expect(sanitizeLocalisedBody('a & b\n\nsecond')).toBe('<p>a &amp; b</p><p>second</p>')
    expect(sanitizeLocalisedBody('<p>x</p><script>1</script>')).toBe('<p>x</p>')
  })
})

describe('safe urls', () => {
  it('accepts only plain http(s) URLs', () => {
    expect(safeExternalUrl('https://facebook.com/x')).toBe('https://facebook.com/x')
    expect(safeExternalUrl('http://a.test')).toBe('http://a.test/')
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,1',
      'ftp://a.test',
      '//a.test',
      'https://u:p@a.test',
      'not a url',
      '',
      null,
      5,
    ]) {
      expect(safeExternalUrl(bad)).toBeNull()
    }
  })
  it('builds contact links only from well-formed values', () => {
    expect(whatsappLink('+880 1700-000001')).toBe('https://wa.me/8801700000001')
    expect(whatsappLink('call me')).toBeNull()
    expect(telLink('+8801700000000')).toBe('tel:+8801700000000')
    expect(telLink('javascript:1')).toBeNull()
    expect(mailtoLink('a@b.co')).toBe('mailto:a@b.co')
    expect(mailtoLink('a@b.co?cc=x@y.z')).toBeNull()
  })
})

describe('JSON-LD', () => {
  it('escapes < so a value cannot close the script', () => {
    const text = toJsonLd({ name: '</script><script>alert(1)</script>' })
    expect(text).not.toContain('<')
    expect(JSON.parse(text).name).toBe('</script><script>alert(1)</script>')
  })
  it('writes prices as decimal strings from paisa', () => {
    expect(paisaToDecimal(320000)).toBe('3200.00')
    expect(paisaToDecimal(5)).toBe('0.05')
    expect(paisaToDecimal(12345)).toBe('123.45')
    expect(() => paisaToDecimal(1.5)).toThrow()
  })
  const base = {
    name: 'Pot',
    description: 'd',
    url: 'https://x.test/p',
    images: ['https://x.test/i.webp'],
    sku: 'S1',
    currency: 'BDT',
  }
  it('builds an Offer or AggregateOffer with availability', () => {
    const one = productJsonLd({ ...base, minPrice: 45000, maxPrice: 45000, inStock: true })
    expect(one.offers).toMatchObject({
      '@type': 'Offer',
      price: '450.00',
      priceCurrency: 'BDT',
      availability: 'https://schema.org/InStock',
    })
    const range = productJsonLd({ ...base, minPrice: 45000, maxPrice: 95000, inStock: false })
    expect(range.offers).toMatchObject({
      '@type': 'AggregateOffer',
      lowPrice: '450.00',
      highPrice: '950.00',
      availability: 'https://schema.org/OutOfStock',
    })
  })
  it('numbers breadcrumb items from 1', () => {
    const ld = breadcrumbJsonLd([
      { name: 'Home', url: 'a' },
      { name: 'Pot', url: 'b' },
    ])
    expect(ld.itemListElement.map((i) => i.position)).toEqual([1, 2])
  })
})

describe('images and hours', () => {
  const image = {
    url: 'u960',
    renditions: {
      '960': { url: 'u960', width: 960, height: 960 },
      '160': { url: 'u160', width: 160, height: 160 },
      '480': { url: 'u480', width: 480, height: 480 },
    },
  }
  it('builds srcset smallest first and picks the largest URL', () => {
    expect(srcSet(image)).toBe('u160 160w, u480 480w, u960 960w')
    expect(largestUrl(image)).toBe('u960')
    expect(srcSet({ renditions: {} })).toBeUndefined()
  })
  it('groups consecutive days with the same hours', () => {
    const h = { open: '10:00', close: '19:00' }
    const groups = groupHours({ mon: h, tue: h, wed: h, thu: h, fri: null, sat: h, sun: h })
    expect(groups.map((g) => [g.from, g.to, g.hours?.open ?? null])).toEqual([
      ['mon', 'thu', '10:00'],
      ['fri', 'fri', null],
      ['sat', 'sun', '10:00'],
    ])
    expect(groupHours({})).toEqual([])
  })
})
