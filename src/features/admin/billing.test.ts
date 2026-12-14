import { describe, expect, it } from 'vitest'
import {
  billingInvoiceFileName,
  buyAddonConfirmation,
  cancelAddonConfirmation,
  cancelConfirmation,
  changeKind,
  changePlanConfirmation,
  comparePlans,
  entitlementText,
  periodLine,
  resumeConfirmation,
  subscribeConfirmation,
  subscriptionNotes,
  usageMeter,
  usageMeters,
} from './billing'
import { GROWTH, OFFER, PURCHASE, SCALE, STARTER, subscription } from '@/test/billing-fixtures'
import type { UsageRow } from './types'

const row = (extra: Partial<UsageRow>): UsageRow => ({
  key: 'products.max',
  name: 'Products',
  category: 'catalog_media',
  type: 'limit',
  unit: null,
  limit: 50,
  used: 10,
  remaining: 40,
  tracked: true,
  ...extra,
})

describe('usageMeter', () => {
  it('reads numbers as text with a state for every case', () => {
    expect(usageMeter(row({ used: 10 }))).toMatchObject({
      state: 'ok',
      text: '10 of 50',
      status: '',
    })
    expect(usageMeter(row({ used: 40 }))).toMatchObject({ state: 'near', status: 'Near the limit' })
    expect(usageMeter(row({ used: 50 }))).toMatchObject({
      state: 'full',
      status: 'At the limit',
      ratio: 1,
    })
    expect(usageMeter(row({ used: 53 }))).toMatchObject({
      state: 'over',
      status: 'Over the limit by 3',
      ratio: 1,
    })
    expect(usageMeter(row({ limit: -1, used: 7 }))).toMatchObject({
      state: 'unlimited',
      text: '7 used, no limit',
    })
    expect(usageMeter(row({ tracked: false, used: null }))).toMatchObject({
      state: 'untracked',
      text: 'Not counted yet',
    })
  })
  it('shows a unit (but not the word count), and a limit of zero as not included', () => {
    expect(usageMeter(row({ unit: 'count' })).text).toBe('10 of 50')
    expect(usageMeter(row({ unit: 'gb', limit: 5, used: 1.234 })).text).toBe('1.23 of 5 GB')
    expect(usageMeter(row({ limit: 0, used: 0 }))).toMatchObject({
      state: 'ok',
      status: 'Not part of your plan',
    })
  })
  it('lists the worst first and keeps the API order otherwise', () => {
    const rows = [
      row({ key: 'a', used: 1 }),
      row({ key: 'b', used: 99 }),
      row({ key: 'c', used: 45 }),
      row({ key: 'd', used: 2 }),
    ]
    expect(usageMeters(rows).map((m) => m.key)).toEqual(['b', 'c', 'a', 'd'])
  })
})

describe('plan words and comparison', () => {
  it('words features and limits', () => {
    expect(entitlementText({ type: 'feature', unit: null, value: true })).toBe('Included')
    expect(entitlementText({ type: 'feature', unit: null, value: false })).toBe('Not included')
    expect(entitlementText({ type: 'limit', unit: null, value: -1 })).toBe('No limit')
    expect(entitlementText({ type: 'limit', unit: 'gb', value: 5 })).toBe('Up to 5 GB')
    expect(entitlementText({ type: 'enum', unit: null, value: 'advanced' })).toBe('advanced')
  })
  it('lists only what differs, and what each change means', () => {
    const diff = comparePlans(GROWTH.entitlements, STARTER.entitlements)
    expect(diff.map((d) => [d.key, d.kind])).toEqual([
      ['products.max', 'less'],
      ['bulk_import.enabled', 'lose'],
    ])
    expect(comparePlans(GROWTH.entitlements, SCALE.entitlements)).toEqual([
      expect.objectContaining({ key: 'products.max', kind: 'more', to: 'No limit' }),
    ])
  })
})

describe('changeKind', () => {
  const price = (amount: number, interval: 'month' | 'year' = 'month') => ({ amount, interval })
  it('follows the API: trial swap, dearer now, cheaper or equal at the renewal', () => {
    const sub = subscription()
    expect(changeKind(sub, { slug: 'growth' }, price(200000))).toBe('same')
    expect(changeKind(sub, { slug: 'scale' }, price(500000))).toBe('upgrade')
    expect(changeKind(sub, { slug: 'starter' }, price(50000))).toBe('downgrade')
    expect(changeKind(sub, { slug: 'other' }, price(200000))).toBe('downgrade')
    expect(
      changeKind(subscription({ status: 'trialing' }), { slug: 'starter' }, price(50000)),
    ).toBe('swap')
  })
  it('compares a yearly price by its monthly share', () => {
    const sub = subscription()
    expect(changeKind(sub, { slug: 'growth' }, price(2400000, 'year'))).toBe('downgrade') // 200000 a month
    expect(changeKind(sub, { slug: 'growth' }, price(3000000, 'year'))).toBe('upgrade') // 250000 a month
  })
})

describe('confirmations say what will happen and only describe the call', () => {
  const sub = subscription()
  it('an upgrade starts now and bills the full price', () => {
    const c = changePlanConfirmation({
      subscription: sub,
      currentPlan: GROWTH,
      target: SCALE,
      interval: 'month',
    })!
    expect(c.lines.join(' ')).toMatch(/today/)
    expect(c.lines.join(' ')).toMatch(/full price, ৳5,000 a month/)
    expect(c.request).toEqual({
      method: 'POST',
      path: 'billing/subscription/change',
      body: { planSlug: 'scale', interval: 'month' },
    })
  })
  it('a downgrade waits for the renewal date and names what is lost', () => {
    const c = changePlanConfirmation({
      subscription: sub,
      currentPlan: GROWTH,
      target: STARTER,
      interval: 'month',
    })!
    const text = c.lines.join(' ')
    expect(text).toContain('1 Jan 2027')
    expect(text).toContain('you lose or get less of')
    expect(text).toContain('bulk import enabled (Included becomes Not included)')
    expect(c.confirmLabel).toMatch(/^Schedule/)
  })
  it('a trial swap keeps the trial, and the same plan has no confirmation', () => {
    const trial = subscription({ status: 'trialing', trialEndsAt: '2026-12-20T00:00:00.000Z' })
    const c = changePlanConfirmation({
      subscription: trial,
      currentPlan: GROWTH,
      target: STARTER,
      interval: 'month',
    })!
    expect(c.lines[0]).toContain('20 Dec 2026')
    expect(
      changePlanConfirmation({
        subscription: sub,
        currentPlan: GROWTH,
        target: GROWTH,
        interval: 'month',
      }),
    ).toBeNull()
    expect(
      changePlanConfirmation({
        subscription: sub,
        currentPlan: GROWTH,
        target: { ...SCALE, prices: [] },
        interval: 'month',
      }),
    ).toBeNull()
  })
  it('cancel names the date and keeps a reason short', () => {
    const c = cancelConfirmation(sub, '  too dear  ')
    expect(c.lines.join(' ')).toContain('1 Jan 2027')
    expect(c.request).toEqual({
      method: 'POST',
      path: 'billing/subscription/cancel',
      body: { reason: 'too dear' },
    })
    expect(cancelConfirmation(sub).request.body).toEqual({})
  })
  it('resume, subscribe, buy and cancel an add-on', () => {
    expect(resumeConfirmation(sub).lines.join(' ')).toContain('renews on 1 Jan 2027')
    expect(resumeConfirmation(sub).request).toEqual({
      method: 'POST',
      path: 'billing/subscription/resume',
    })
    const s = subscribeConfirmation(SCALE, 'year')!
    expect(s.lines.join(' ')).toMatch(/no trial/)
    expect(s.lines.join(' ')).toMatch(/due in 7 days/)
    expect(s.request.body).toEqual({ planSlug: 'scale', interval: 'year' })
    const free = subscribeConfirmation(
      { ...STARTER, prices: [{ interval: 'month', currency: 'BDT', amount: 0 }] },
      'month',
    )!
    expect(free.lines[0]).toMatch(/free/)
    const buy = buyAddonConfirmation(OFFER, 2)
    expect(buy.lines[0]).toBe('2 × Extra staff seat costs ৳600 every month.')
    expect(buy.request.body).toEqual({ addonKey: 'extra-staff', quantity: 2 })
    const cancel = cancelAddonConfirmation(PURCHASE, sub)
    expect(cancel.lines[0]).toContain('1 Jan 2027')
    expect(cancel.request).toEqual({ method: 'DELETE', path: `billing/addons/${PURCHASE.id}` })
  })
})

describe('subscription notes', () => {
  it('warns about a payment due, a pending cancellation, a scheduled change and read-only', () => {
    expect(subscriptionNotes(subscription({ status: 'past_due' }), 'ok')[0]).toMatchObject({
      tone: 'bad',
    })
    const cancelling = subscriptionNotes(subscription({ cancelAtPeriodEnd: true }), 'ok')
    expect(cancelling[0]!.text).toContain('end on 1 Jan 2027')
    const scheduled = subscriptionNotes(
      subscription({
        scheduledChange: {
          plan: { id: 'x', slug: 'starter', name: 'Starter' },
          version: { id: 'v', version: 1, name: 'v1' },
          price: { interval: 'month', currency: 'BDT', amount: 50000 },
          effectiveAt: '2027-01-01T00:00:00.000Z',
        },
      }),
      'ok',
    )
    expect(scheduled[0]!.text).toContain('changes to Starter')
    expect(subscriptionNotes(null, 'read_only').map((n) => n.tone)).toEqual(['warn', 'bad'])
    expect(subscriptionNotes(subscription(), 'over_limit')[0]!.text).toMatch(/beyond your plan/)
    expect(subscriptionNotes(subscription(), 'ok')).toEqual([])
  })
  it('words the period', () => {
    expect(periodLine(subscription())).toContain('renews on 1 Jan 2027')
    expect(periodLine(subscription({ cancelAtPeriodEnd: true }))).toBe('Ends on 1 Jan 2027')
    expect(
      periodLine(subscription({ status: 'cancelled', endedAt: '2026-12-05T00:00:00.000Z' })),
    ).toBe('Ended on 5 Dec 2026')
  })
})

describe('billingInvoiceFileName', () => {
  it('uses the API name when it is a safe pdf name, else the number', () => {
    expect(billingInvoiceFileName('attachment; filename="INV-000007.pdf"', 'INV-000007')).toBe(
      'INV-000007.pdf',
    )
    expect(billingInvoiceFileName(null, 'INV 7/../x')).toBe('INV7..x.pdf')
    expect(billingInvoiceFileName('attachment; filename="../../evil"', 'INV-1')).toBe('INV-1.pdf')
  })
})
