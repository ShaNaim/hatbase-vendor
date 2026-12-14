import {
  DEFAULT_THRESHOLDS,
  findFailures,
  firstProductSlug,
  formatTable,
  reportName,
  resolveThresholds,
  scoresFromCategories,
} from './lighthouse-report'

const good = { performance: 0.9, accessibility: 1, 'best-practices': 1, seo: 1 }

describe('lighthouse report', () => {
  it('has the default minimums', () => {
    expect(resolveThresholds()).toEqual(DEFAULT_THRESHOLDS)
  })

  it('overrides from env, then flags, as 0 to 1 or 0 to 100', () => {
    const t = resolveThresholds(
      { seo: '0.9' },
      {
        LIGHTHOUSE_MIN_PERFORMANCE: '70',
        LIGHTHOUSE_MIN_BEST_PRACTICES: '',
        LIGHTHOUSE_MIN_SEO: '1',
      },
    )
    expect(t.performance).toBe(0.7)
    expect(t.seo).toBe(0.9)
    expect(t['best-practices']).toBe(0.95)
  })

  it('rejects a threshold that is not a number', () => {
    expect(() => resolveThresholds({ seo: 'high' })).toThrow(/seo threshold/)
    expect(() => resolveThresholds({ seo: '-1' })).toThrow()
  })

  it('reads the four scores and keeps a missing one as null', () => {
    expect(
      scoresFromCategories({
        performance: { score: 0.5 },
        seo: { score: null },
        accessibility: { score: 1 },
      }),
    ).toEqual({ performance: 0.5, accessibility: 1, 'best-practices': null, seo: null })
  })

  it('finds scores under the minimum and counts a missing score as a failure', () => {
    const failures = findFailures(
      [
        { path: '/en', scores: good },
        { path: '/en/shop', scores: { ...good, performance: 0.79, seo: null } },
      ],
      DEFAULT_THRESHOLDS,
    )
    expect(failures.map((f) => `${f.path} ${f.category}`)).toEqual([
      '/en/shop performance',
      '/en/shop seo',
    ])
  })

  it('does not fail a score that rounds up to the minimum', () => {
    expect(
      findFailures([{ path: '/', scores: { ...good, accessibility: 0.949 } }], DEFAULT_THRESHOLDS),
    ).toEqual([])
  })

  it('prints a table with the failing scores marked', () => {
    const table = formatTable(
      [
        { path: '/en', scores: good },
        { path: '/en/cart', scores: { ...good, performance: 0.62, seo: null } },
      ],
      DEFAULT_THRESHOLDS,
    )
    const lines = table.split('\n')
    expect(lines[0]).toMatch(/^Page\s+Performance\s+Accessibility\s+Best practices\s+SEO$/)
    expect(lines[2]).toMatch(/^\/en\s+90\s+100\s+100\s+100$/)
    expect(lines[3]).toMatch(/^\/en\/cart\s+62 !\s+100\s+100\s+n\/a !$/)
    expect(table).toContain('performance 80, accessibility 95')
  })

  it('names report files after the page', () => {
    expect(reportName('/en')).toBe('en')
    expect(reportName('/en/product/clay-lamp')).toBe('en-product-clay-lamp')
    expect(reportName('/')).toBe('root')
  })

  it('finds the first product link in the shop page', () => {
    const html =
      '<a href="/en/shop">x</a><a href="/en/product/clay-lamp">a</a><a href="/en/product/b">b</a>'
    expect(firstProductSlug(html)).toBe('clay-lamp')
    expect(firstProductSlug('<a href="/en/shop">x</a>')).toBeNull()
  })

  it('does not fail an exempt category and says why in the table', () => {
    const results = [
      {
        path: '/en/cart',
        scores: { ...good, seo: 0.66 },
        exempt: { seo: 'the page is noindex on purpose' },
      },
    ]
    expect(findFailures(results, DEFAULT_THRESHOLDS)).toEqual([])
    const table = formatTable(results, DEFAULT_THRESHOLDS)
    expect(table).toMatch(/66 \*/)
    expect(table).toContain('* /en/cart seo is not checked: the page is noindex on purpose')
  })
})
