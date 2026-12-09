import { describe, expect, it } from 'vitest'
import { paisaToInput, parseCount, parsePaisa, parseSignedCount } from './money'

describe('parsePaisa', () => {
  it.each([
    ['1250', 125000],
    ['1,250', 125000],
    ['1250.5', 125050],
    ['1250.50', 125050],
    ['0.05', 5],
    ['.5', null],
    ['0', 0],
    ['৳ 1,25,000', 12500000],
    ['  99.99 ', 9999],
    ['19.9', 1990],
    ['0.29', 29],
    ['4.35', 435],
    ['999999999', 99999999900],
  ])('%s -> %s', (input, paisa) => expect(parsePaisa(input)).toBe(paisa))

  it.each([
    '',
    ' ',
    '-5',
    '1.234',
    '1.',
    'abc',
    '12abc',
    '1e3',
    '1000000000',
    '1.2.3',
    '১২৩',
    'NaN',
  ])('rejects %j', (input) => expect(parsePaisa(input)).toBeNull())

  it('is exact where floats are not (0.1 + 0.2 style values)', () => {
    expect(parsePaisa('1.15')).toBe(115) // 1.15 * 100 = 114.99999999999999 as a float
    expect(parsePaisa('8.2')).toBe(820) // 8.2 * 100 = 819.9999999999999
    expect(parsePaisa('33.33')).toBe(3333)
  })
})

describe('paisaToInput', () => {
  it.each([
    [125000, '1250'],
    [125050, '1250.50'],
    [5, '0.05'],
    [0, '0'],
    [99, '0.99'],
    [100, '1'],
    [null, ''],
    [undefined, ''],
  ])('%s -> %j', (paisa, text) => expect(paisaToInput(paisa)).toBe(text))

  it('round-trips', () => {
    for (const p of [0, 1, 99, 100, 101, 12345, 99999999900])
      expect(parsePaisa(paisaToInput(p))).toBe(p)
  })

  it('refuses fractions and negatives', () => {
    expect(() => paisaToInput(1.5)).toThrow(RangeError)
    expect(() => paisaToInput(-1)).toThrow(RangeError)
  })
})

describe('counts', () => {
  it('parses whole numbers', () => {
    expect(parseCount('12')).toBe(12)
    expect(parseCount(' 0 ')).toBe(0)
    for (const bad of ['', '-1', '1.5', '1e3', 'x', '99999999999'])
      expect(parseCount(bad)).toBeNull()
    expect(parseCount('101', 100)).toBeNull()
  })
  it('parses signed whole numbers', () => {
    expect(parseSignedCount('-3')).toBe(-3)
    expect(parseSignedCount('+5')).toBe(5)
    expect(parseSignedCount('12')).toBe(12)
    for (const bad of ['', '--1', '1.5', '+', 'a']) expect(parseSignedCount(bad)).toBeNull()
  })
})
