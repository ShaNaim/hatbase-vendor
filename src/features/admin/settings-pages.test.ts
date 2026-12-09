import { describe, expect, it } from 'vitest'
import { pageRow } from '@/test/settings-fixtures'
import { storeSettings } from '@/test/settings-fixtures'
import { policiesFormValues, policiesSchema, toPoliciesPatch } from './settings-policies'
import { emptyPage, pageFormValues, pageSchema, slugify, toPageBody } from './settings-pages'

describe('slugify', () => {
  it('makes a web address from a title', () => {
    expect(slugify('Our Story!')).toBe('our-story')
    expect(slugify('  Delivery & Returns — 2026 ')).toBe('delivery-returns-2026')
    expect(slugify('কাঁথা')).toBe('')
    expect(slugify('x'.repeat(100))).toHaveLength(80)
  })
})

describe('pageSchema', () => {
  const ok = { ...emptyPage, title: 'Our story', slug: 'our-story' }
  it('needs a title and a clean address', () => {
    expect(pageSchema.safeParse(ok).success).toBe(true)
    expect(pageSchema.safeParse({ ...ok, title: ' ' }).success).toBe(false)
    for (const bad of ['', 'Our Story', 'our--story', '-x', 'x-', 'a_b', 'x'.repeat(81)])
      expect(pageSchema.safeParse({ ...ok, slug: bad }).success, bad).toBe(false)
    expect(pageSchema.safeParse({ ...ok, sort: '-1' }).success).toBe(false)
    expect(pageSchema.safeParse({ ...ok, sort: '100001' }).success).toBe(false)
    expect(pageSchema.safeParse({ ...ok, bodyHtml: 'x'.repeat(200_001) }).success).toBe(false)
  })
})

describe('toPageBody', () => {
  it('builds a create body with null for empty search fields and 0 for no order', () => {
    expect(
      toPageBody(
        { ...emptyPage, title: ' Our story ', slug: 'our-story', bodyHtml: '<p>Hi</p>' },
        { translate: false },
      ),
    ).toEqual({
      slug: 'our-story',
      title: 'Our story',
      bodyHtml: '<p>Hi</p>',
      status: 'draft',
      seo: { title: null, description: null },
      sort: 0,
    })
  })

  it('merges Bengali text into the stored translations when the plan allows', () => {
    const page = pageRow({ translations: { bn: { title: 'পুরনো' }, fr: { title: 'x' } } })
    const body = toPageBody(
      { ...pageFormValues(page), bnBody: '<p>নতুন</p>' },
      { translate: true, current: page },
    )
    expect(body.translations).toEqual({
      bn: { title: 'পুরনো', bodyHtml: '<p>নতুন</p>' },
      fr: { title: 'x' },
    })
    expect(
      toPageBody(pageFormValues(page), { translate: false, current: page }),
    ).not.toHaveProperty('translations')
  })

  it('fills the form from a page, an empty seo object included', () => {
    const v = pageFormValues(pageRow({ seo: {}, sort: 3 }))
    expect(v.seoTitle).toBe('')
    expect(v.sort).toBe('3')
  })
})

describe('policies', () => {
  it('sends the whole policies section, keeping other translations', () => {
    const s = storeSettings()
    const v = { ...policiesFormValues(s), privacy: '<p>We keep little.</p>', bnTerms: '<p>শর্ত</p>' }
    const patch = toPoliciesPatch(v, s, { translate: true })
    expect(patch.policies).toEqual({
      returns: '<p>Returns</p>',
      shipping: null,
      privacy: '<p>We keep little.</p>',
      terms: null,
    })
    expect(patch.translations).toEqual({
      bn: { tagline: 'মাটি', 'policies.returns': '<p>ফেরত</p>', 'policies.terms': '<p>শর্ত</p>' },
    })
  })

  it('leaves translations out when nothing changed or the plan has none', () => {
    const s = storeSettings()
    expect(toPoliciesPatch(policiesFormValues(s), s, { translate: true })).not.toHaveProperty(
      'translations',
    )
    expect(
      toPoliciesPatch({ ...policiesFormValues(s), bnTerms: 'x' }, s, { translate: false }),
    ).not.toHaveProperty('translations')
  })

  it('limits each policy to 50,000 characters', () => {
    const v = policiesFormValues(storeSettings())
    expect(policiesSchema.safeParse({ ...v, terms: 'x'.repeat(50_001) }).success).toBe(false)
  })
})
