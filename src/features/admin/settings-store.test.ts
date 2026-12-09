import { describe, expect, it } from 'vitest'
import { storeSettings } from '@/test/settings-fixtures'
import { readOnlyFacts, storeFormValues, storeSchema, toStorePatch } from './settings-store'

const values = () => storeFormValues(storeSettings())

describe('storeFormValues', () => {
  it('fills the form from the answer: hours, empty links and Bengali text', () => {
    const v = values()
    expect(v.tagline).toBe('Clay and cloth')
    expect(v.whatsapp).toBe('')
    expect(v.instagram).toBe('https://instagram.com/x')
    expect(v.hours.mon).toEqual({ closed: false, open: '10:00', close: '20:00' })
    expect(v.hours.sun.closed).toBe(true)
    // A day the API does not list is closed too.
    expect(v.hours.tue.closed).toBe(true)
    expect(v.bnTagline).toBe('মাটি')
  })

  it('copes with a store whose sections are still empty objects', () => {
    const v = storeFormValues(storeSettings({ social: {}, seo: {}, announcementBar: {} }))
    expect(v.facebook).toBe('')
    expect(v.seoTitle).toBe('')
    expect(v.announcementEnabled).toBe(false)
  })
})

describe('storeSchema', () => {
  it('accepts the stored values', () => {
    expect(storeSchema.safeParse(values()).success).toBe(true)
  })

  it('needs the announcement text when the bar is on', () => {
    const r = storeSchema.safeParse({
      ...values(),
      announcementEnabled: true,
      announcementText: ' ',
    })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(['announcementText'])
    expect(
      storeSchema.safeParse({ ...values(), announcementEnabled: false, announcementText: '' })
        .success,
    ).toBe(true)
  })

  it('checks lengths, links and 24-hour times of open days only', () => {
    expect(storeSchema.safeParse({ ...values(), seoTitle: 'x'.repeat(71) }).success).toBe(false)
    expect(storeSchema.safeParse({ ...values(), facebook: 'facebook.com/x' }).success).toBe(false)
    const open = { closed: false, open: '9:00', close: '24:00' }
    const bad = storeSchema.safeParse({ ...values(), hours: { ...values().hours, tue: open } })
    expect(bad.error?.issues.map((i) => i.path.join('.'))).toEqual([
      'hours.tue.open',
      'hours.tue.close',
    ])
    // A closed day's leftover times are not checked.
    const closed = { closed: true, open: 'x', close: 'y' }
    expect(
      storeSchema.safeParse({ ...values(), hours: { ...values().hours, tue: closed } }).success,
    ).toBe(true)
  })
})

describe('toStorePatch', () => {
  const current = storeSettings()

  it('sends whole sections, null for empty boxes, and a local phone as E.164', () => {
    const patch = toStorePatch(
      { ...values(), phone: '01812345678', whatsapp: '', description: '' },
      current,
      { translate: false },
    )
    expect(patch.contact).toEqual({
      email: 'hello@example.com',
      phone: '+8801812345678',
      whatsapp: null,
      address: 'Dhaka',
      mapsUrl: null,
    })
    expect(patch.description).toBeNull()
    expect(patch.social).toEqual({
      facebook: null,
      instagram: 'https://instagram.com/x',
      tiktok: null,
      youtube: null,
      x: null,
    })
    expect(patch.announcementBar).toEqual({ enabled: true, text: 'Eid sale', url: null })
    expect(patch.businessHours).toMatchObject({
      mon: { open: '10:00', close: '20:00' },
      sun: null,
      tue: null,
    })
  })

  it('never sends what this page leaves to the platform', () => {
    const keys = Object.keys(toStorePatch(values(), current, { translate: true }))
    for (const k of [
      'name',
      'supportedLocales',
      'defaultLocale',
      'timezone',
      'currency',
      'theme',
      'tax',
      'checkout',
      'maintenanceMode',
      'policies',
    ])
      expect(keys).not.toContain(k)
  })

  it('sends translations only when the plan allows and something changed, keeping the rest', () => {
    expect(toStorePatch(values(), current, { translate: true })).not.toHaveProperty('translations')
    const changed = toStorePatch({ ...values(), bnDescription: 'নতুন বিবরণ' }, current, {
      translate: true,
    })
    expect(changed.translations).toEqual({
      bn: { tagline: 'মাটি', 'policies.returns': '<p>ফেরত</p>', description: 'নতুন বিবরণ' },
    })
    expect(
      toStorePatch({ ...values(), bnDescription: 'নতুন' }, current, { translate: false }),
    ).not.toHaveProperty('translations')
  })
})

describe('readOnlyFacts', () => {
  it('lists the fixed settings in words', () => {
    const facts = Object.fromEntries(readOnlyFacts(storeSettings()).map((f) => [f.label, f.value]))
    expect(facts['Store name']).toBe('Mati & Moni')
    expect(facts['Time zone']).toBe('Asia/Dhaka')
    expect(facts['Languages']).toBe('en, bn')
    expect(facts['Cash on delivery']).toBe('On')
    expect(facts['Tax']).toBe('0% (included in prices)')
    expect(facts['Maintenance mode']).toBe('Off')
  })
})
