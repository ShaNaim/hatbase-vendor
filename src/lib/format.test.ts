import { formatBdt, formatDate, formatDateTime, formatInteger } from './format'

describe('formatBdt (en)', () => {
  it.each([
    [0, '৳0'],
    [100, '৳1'],
    [5, '৳0.05'],
    [50, '৳0.50'],
    [99, '৳0.99'],
    [125_000, '৳1,250'],
    [125_050, '৳1,250.50'],
    [99_900, '৳999'],
    [100_000, '৳1,000'],
    [12_500_000, '৳1,25,000'],
    [1_234_567_800, '৳1,23,45,678'],
    [12_345_678_901, '৳12,34,56,789.01'],
  ])('%i paisa is %s', (paisa, expected) => {
    expect(formatBdt(paisa, 'en')).toBe(expected)
  })

  it('handles negative amounts', () => {
    expect(formatBdt(-125_050, 'en')).toBe('-৳1,250.50')
    expect(formatBdt(-5, 'en')).toBe('-৳0.05')
    expect(formatBdt(-12_500_000, 'en')).toBe('-৳1,25,000')
  })

  it('handles very large values exactly', () => {
    expect(formatBdt(Number.MAX_SAFE_INTEGER, 'en')).toBe('৳9,00,71,99,25,47,409.91')
    expect(formatBdt(10n ** 20n + 7n, 'en')).toBe('৳10,00,00,00,00,00,00,00,000.07')
  })

  it('refuses floats and non-finite numbers', () => {
    expect(() => formatBdt(12.5, 'en')).toThrow(RangeError)
    expect(() => formatBdt(Number.NaN, 'en')).toThrow(RangeError)
    expect(() => formatBdt(Infinity, 'en')).toThrow(RangeError)
  })
})

describe('formatBdt (bn)', () => {
  it('uses Bengali digits and keeps the grouping', () => {
    expect(formatBdt(0, 'bn')).toBe('৳০')
    expect(formatBdt(125_050, 'bn')).toBe('৳১,২৫০.৫০')
    expect(formatBdt(12_500_000, 'bn')).toBe('৳১,২৫,০০০')
    expect(formatBdt(-5, 'bn')).toBe('-৳০.০৫')
  })
})

describe('formatInteger', () => {
  it('groups and localises', () => {
    expect(formatInteger(1234567, 'en')).toBe('12,34,567')
    expect(formatInteger(-12, 'bn')).toBe('-১২')
    expect(() => formatInteger(1.5, 'en')).toThrow(RangeError)
  })
})

describe('dates', () => {
  it('formats in Bangladesh time', () => {
    // 20:00 UTC on 1 Dec is already 2 Dec in Dhaka (UTC+6).
    expect(formatDate('2026-12-01T20:00:00Z', 'en')).toBe('2 Dec 2026')
  })

  it('uses Bengali digits and month names in bn', () => {
    const text = formatDate('2026-12-01T20:00:00Z', 'bn')
    expect(text).toMatch(/^[০-৯]+ \S+ [০-৯]{4}$/)
    expect(text).toContain('২০২৬')
    expect(text).not.toMatch(/\d/)
  })

  it('includes the time in formatDateTime and tolerates bad input', () => {
    expect(formatDateTime('2026-12-01T20:30:00Z', 'en')).toMatch(/2 Dec 2026.*2:30/)
    expect(formatDate('not a date', 'en')).toBe('')
  })
})
