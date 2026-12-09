import { describe, expect, it } from 'vitest'
import {
  mergeTranslations,
  optionalEmail,
  optionalPhone,
  optionalUrl,
  orNull,
  phoneOrNull,
  sameTranslations,
} from './settings-common'

describe('field checks', () => {
  it('lets a box stay empty and otherwise checks its kind', () => {
    expect(optionalUrl('Link').safeParse('').success).toBe(true)
    expect(optionalUrl('Link').safeParse('https://x.example/a').success).toBe(true)
    for (const bad of [
      'x.example',
      'javascript:alert(1)',
      'ftp://x.example',
      `https://x.example/${'a'.repeat(2050)}`,
    ])
      expect(optionalUrl('Link').safeParse(bad).success, bad).toBe(false)
    expect(optionalEmail('Email').safeParse('a@b.example').success).toBe(true)
    expect(optionalEmail('Email').safeParse('a@b').success).toBe(false)
    expect(optionalPhone('Phone').safeParse('01712345678').success).toBe(true)
    expect(optionalPhone('Phone').safeParse('12').success).toBe(false)
  })

  it('turns empty text into null and a local phone into E.164', () => {
    expect(orNull('  ')).toBeNull()
    expect(orNull(' hi ')).toBe('hi')
    expect(phoneOrNull('01712345678')).toBe('+8801712345678')
    expect(phoneOrNull('')).toBeNull()
  })
})

describe('mergeTranslations', () => {
  const current = {
    bn: { tagline: 'মাটি', 'policies.returns': '<p>ফেরত</p>' },
    fr: { tagline: 'x' },
  }

  it('keeps every other locale and field, because the API replaces the whole object', () => {
    expect(mergeTranslations(current, 'bn', { description: ' নতুন ' })).toEqual({
      bn: { tagline: 'মাটি', 'policies.returns': '<p>ফেরত</p>', description: 'নতুন' },
      fr: { tagline: 'x' },
    })
  })

  it('removes a field that was emptied, and a locale left with nothing', () => {
    expect(mergeTranslations(current, 'bn', { tagline: '' }).bn).toEqual({
      'policies.returns': '<p>ফেরত</p>',
    })
    expect(mergeTranslations({ bn: { tagline: 'a' } }, 'bn', { tagline: ' ' })).toEqual({})
  })

  it('copes with nothing stored and with null values', () => {
    expect(mergeTranslations(undefined, 'bn', { tagline: 'a' })).toEqual({ bn: { tagline: 'a' } })
    expect(mergeTranslations({ bn: { a: null } }, 'bn', {})).toEqual({})
  })

  it('compares without caring about key order', () => {
    expect(sameTranslations({ bn: { a: '1', b: '2' } }, { bn: { b: '2', a: '1' } })).toBe(true)
    expect(sameTranslations({ bn: { a: '1' } }, { bn: { a: '2' } })).toBe(false)
  })
})
