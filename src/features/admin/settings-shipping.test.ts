import { describe, expect, it } from 'vitest'
import { DISTRICTS } from '@/features/checkout/districts'
import { formatBdt } from '@/lib/format'
import {
  describeRate,
  describeRegions,
  emptyRate,
  emptyZone,
  KNOWN_REGIONS,
  rateFormValues,
  rateSchema,
  REGION_GROUPS,
  regionSlug,
  toRateBody,
  toZoneBody,
  zoneSchema,
} from './settings-shipping'
import { rateRow } from '@/test/settings-fixtures'

const money = (p: number) => formatBdt(p, 'en')

describe('region codes', () => {
  it('has 8 divisions and 64 districts as the API names them', () => {
    expect(REGION_GROUPS).toHaveLength(8)
    expect(REGION_GROUPS.flatMap((g) => g.districts)).toHaveLength(64)
    expect(DISTRICTS).toHaveLength(64)
    expect(KNOWN_REGIONS.size).toBe(72)
    for (const code of [
      'district:dhaka',
      'district:coxs-bazar',
      'division:sylhet',
      'division:chattogram',
    ])
      expect(KNOWN_REGIONS.has(code), code).toBe(true)
    expect(regionSlug("Cox's Bazar")).toBe('coxs-bazar')
  })

  it('describes a zone in words, and no regions as the rest of the country', () => {
    expect(describeRegions([])).toBe('Rest of Bangladesh')
    expect(describeRegions(['district:dhaka', 'division:sylhet'])).toBe('Dhaka, Sylhet division')
  })
})

describe('zoneSchema and toZoneBody', () => {
  it('needs a name and only known regions', () => {
    expect(
      zoneSchema.safeParse({ ...emptyZone, name: 'Inside Dhaka', regions: ['district:dhaka'] })
        .success,
    ).toBe(true)
    expect(zoneSchema.safeParse(emptyZone).success).toBe(false)
    expect(
      zoneSchema.safeParse({ name: 'x', sort: '', regions: ['district:atlantis'] }).success,
    ).toBe(false)
    expect(zoneSchema.safeParse({ name: 'x', sort: '10001', regions: [] }).success).toBe(false)
  })
  it('sends BD, the chosen regions and a numeric order', () => {
    expect(toZoneBody({ name: ' Outside ', sort: '', regions: [] })).toEqual({
      name: 'Outside',
      countries: ['BD'],
      regions: [],
      sort: 0,
    })
    expect(toZoneBody({ name: 'A', sort: '5', regions: ['district:dhaka'] }).sort).toBe(5)
  })
})

describe('rate form', () => {
  const ok = { ...emptyRate, name: 'Standard', amount: '80' }

  it('takes taka and sends integer paisa', () => {
    expect(
      toRateBody({ ...ok, amount: '120.50', freeOver: '2,000', daysMin: '2', daysMax: '3' }),
    ).toEqual({
      name: 'Standard',
      type: 'flat',
      amount: 12050,
      minWeightG: null,
      maxWeightG: null,
      freeOverSubtotal: 200000,
      estimatedDaysMin: 2,
      estimatedDaysMax: 3,
      codAllowed: true,
    })
    expect(toRateBody({ ...ok, amount: '0' }).amount).toBe(0)
  })

  it('rejects a bad price, a third decimal, and free-over of zero', () => {
    for (const bad of ['', 'abc', '-5', '80.555'])
      expect(rateSchema.safeParse({ ...ok, amount: bad }).success, bad).toBe(false)
    expect(rateSchema.safeParse({ ...ok, freeOver: '0' }).success).toBe(false)
    expect(rateSchema.safeParse({ ...ok, freeOver: '500' }).success).toBe(true)
  })

  it('keeps the weight band for a weight rate (default 0) and drops it for a flat one', () => {
    const weight = { ...ok, type: 'weight' as const, maxWeightG: '500' }
    expect(toRateBody(weight)).toMatchObject({ type: 'weight', minWeightG: 0, maxWeightG: 500 })
    expect(toRateBody({ ...weight, type: 'flat', minWeightG: '10' })).toMatchObject({
      minWeightG: null,
      maxWeightG: null,
    })
    expect(toRateBody({ ...weight, maxWeightG: '' }).maxWeightG).toBeNull()
  })

  it('refuses a largest weight below the smallest and fewer days above more days', () => {
    const w = rateSchema.safeParse({ ...ok, type: 'weight', minWeightG: '500', maxWeightG: '100' })
    expect(w.error?.issues[0]?.path).toEqual(['maxWeightG'])
    expect(
      rateSchema.safeParse({ ...ok, type: 'weight', minWeightG: '100', maxWeightG: '100' }).success,
    ).toBe(true)
    const d = rateSchema.safeParse({ ...ok, daysMin: '5', daysMax: '2' })
    expect(d.error?.issues[0]?.path).toEqual(['daysMax'])
    expect(rateSchema.safeParse({ ...ok, daysMax: '366' }).success).toBe(false)
  })

  it('round-trips a stored rate through the form', () => {
    const r = rateRow({
      type: 'weight',
      amount: 15050,
      minWeightG: 0,
      maxWeightG: 1000,
      freeOverSubtotal: 300000,
      estimatedDaysMin: 1,
      estimatedDaysMax: 2,
      codAllowed: false,
    })
    const v = rateFormValues(r)
    expect(v.amount).toBe('150.50')
    expect(v.freeOver).toBe('3000')
    expect(toRateBody(v)).toMatchObject({
      amount: 15050,
      freeOverSubtotal: 300000,
      minWeightG: 0,
      maxWeightG: 1000,
      codAllowed: false,
    })
  })

  it('describes a rate in one line', () => {
    expect(
      describeRate(
        rateRow({
          amount: 8000,
          freeOverSubtotal: 200000,
          estimatedDaysMin: 2,
          estimatedDaysMax: 3,
          codAllowed: false,
        }),
        money,
      ),
    ).toMatch(/^Flat .*80.* · free over .*2,000.* · 2-3 days · no cash on delivery$/)
    expect(
      describeRate(rateRow({ type: 'weight', minWeightG: 500, maxWeightG: null }), money),
    ).toMatch(/500 g and up/)
  })
})
