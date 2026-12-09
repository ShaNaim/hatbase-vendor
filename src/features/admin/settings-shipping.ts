import { z } from 'zod'
import { DIVISIONS, type Division } from '@/features/checkout/districts'
import { paisaToInput, parseCount, parsePaisa } from './money'
import type { ShippingRateBody, ShippingRateRow, ShippingZone, ShippingZoneBody } from './types'

/** The API's slug for a name: "Cox's Bazar" is `coxs-bazar`. Checked against its own list in the test. */
export function regionSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export type RegionGroup = {
  division: { code: string; label: string }
  districts: { code: string; label: string }[]
}

/** Every division with its districts as the API's region codes, in the storefront's order. */
export const REGION_GROUPS: readonly RegionGroup[] = DIVISIONS.map((d: Division) => ({
  division: { code: `division:${d.id}`, label: d.name },
  districts: d.districts.map((x) => ({ code: `district:${regionSlug(x.name)}`, label: x.name })),
}))

const LABELS = new Map<string, string>(
  REGION_GROUPS.flatMap((g) => [
    [g.division.code, `${g.division.label} division`] as const,
    ...g.districts.map((x) => [x.code, x.label] as const),
  ]),
)

export const KNOWN_REGIONS: ReadonlySet<string> = new Set(LABELS.keys())

export const regionLabel = (code: string): string => LABELS.get(code) ?? code

/** What a zone covers, in words. No regions means the rest of the country. */
export function describeRegions(regions: readonly string[]): string {
  if (regions.length === 0) return 'Rest of Bangladesh'
  return regions.map(regionLabel).join(', ')
}

export const zoneSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(100, 'The name can have at most 100 characters.'),
  sort: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || parseCount(v, 10_000) !== null,
      'Use a whole number from 0 to 10000, or leave empty.',
    ),
  regions: z
    .array(z.string())
    .refine((r) => r.every((c) => KNOWN_REGIONS.has(c)), 'Choose regions from the list.'),
})
export type ZoneFormValues = z.infer<typeof zoneSchema>

export const emptyZone: ZoneFormValues = { name: '', sort: '', regions: [] }

export const zoneFormValues = (z: ShippingZone): ZoneFormValues => ({
  name: z.name,
  sort: String(z.sort),
  regions: [...z.regions],
})

export const toZoneBody = (v: ZoneFormValues): ShippingZoneBody => ({
  name: v.name.trim(),
  countries: ['BD'],
  regions: v.regions,
  sort: v.sort.trim() === '' ? 0 : (parseCount(v.sort, 10_000) ?? 0),
})

const optionalCount = (label: string, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === '' || parseCount(v, max) !== null,
      `${label}: use a whole number up to ${max.toLocaleString('en')}, or leave empty.`,
    )

export const rateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a name.')
      .max(100, 'The name can have at most 100 characters.'),
    type: z.enum(['flat', 'weight']),
    amount: z
      .string()
      .trim()
      .refine(
        (v) => parsePaisa(v) !== null,
        'Enter the price in taka, like 80 or 120.50. Use 0 for free.',
      ),
    minWeightG: optionalCount('Smallest weight', 1_000_000_000),
    maxWeightG: optionalCount('Largest weight', 1_000_000_000),
    freeOver: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || (parsePaisa(v) ?? 0) >= 1,
        'Enter taka, like 2000, or leave empty.',
      ),
    daysMin: optionalCount('Fewest days', 365),
    daysMax: optionalCount('Most days', 365),
    codAllowed: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (
      v.type === 'weight' &&
      v.minWeightG !== '' &&
      v.maxWeightG !== '' &&
      Number(v.maxWeightG) < Number(v.minWeightG)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['maxWeightG'],
        message: 'The largest weight must be at least the smallest.',
      })
    if (v.daysMin !== '' && v.daysMax !== '' && Number(v.daysMax) < Number(v.daysMin))
      ctx.addIssue({
        code: 'custom',
        path: ['daysMax'],
        message: 'The most days must be at least the fewest.',
      })
  })
export type RateFormValues = z.infer<typeof rateSchema>

export const emptyRate: RateFormValues = {
  name: '',
  type: 'flat',
  amount: '',
  minWeightG: '',
  maxWeightG: '',
  freeOver: '',
  daysMin: '',
  daysMax: '',
  codAllowed: true,
}

const num = (n: number | null) => (n === null ? '' : String(n))

export const rateFormValues = (r: ShippingRateRow): RateFormValues => ({
  name: r.name,
  type: r.type,
  amount: paisaToInput(r.amount),
  minWeightG: num(r.minWeightG),
  maxWeightG: num(r.maxWeightG),
  freeOver: paisaToInput(r.freeOverSubtotal),
  daysMin: num(r.estimatedDaysMin),
  daysMax: num(r.estimatedDaysMax),
  codAllowed: r.codAllowed,
})

const count = (v: string): number | null => (v.trim() === '' ? null : parseCount(v))

/**
 * The whole rate, so a patch is the merged rate the API checks. Prices are taka typed as text and
 * sent as integer paisa. A flat rate carries no weight band; a weight rate with no smallest
 * weight starts at 0 (the API's default).
 */
export function toRateBody(v: RateFormValues): ShippingRateBody {
  const weight = v.type === 'weight'
  return {
    name: v.name.trim(),
    type: v.type,
    amount: parsePaisa(v.amount) ?? 0,
    minWeightG: weight ? (count(v.minWeightG) ?? 0) : null,
    maxWeightG: weight ? count(v.maxWeightG) : null,
    freeOverSubtotal: v.freeOver.trim() === '' ? null : parsePaisa(v.freeOver),
    estimatedDaysMin: count(v.daysMin),
    estimatedDaysMax: count(v.daysMax),
    codAllowed: v.codAllowed,
  }
}

/** One line for a rate: "Flat ৳80 · free over ৳2,000 · 2-3 days · no cash on delivery". */
export function describeRate(r: ShippingRateRow, money: (paisa: number) => string): string {
  const parts: string[] = []
  if (r.type === 'flat') parts.push(`Flat ${money(r.amount)}`)
  else {
    const from = r.minWeightG ?? 0
    const band = r.maxWeightG === null ? `${from} g and up` : `${from}-${r.maxWeightG} g`
    parts.push(`${money(r.amount)} for ${band}`)
  }
  if (r.freeOverSubtotal !== null) parts.push(`free over ${money(r.freeOverSubtotal)}`)
  if (r.estimatedDaysMin !== null || r.estimatedDaysMax !== null) {
    const a = r.estimatedDaysMin
    const b = r.estimatedDaysMax
    parts.push(a !== null && b !== null && a !== b ? `${a}-${b} days` : `${a ?? b} days`)
  }
  if (!r.codAllowed) parts.push('no cash on delivery')
  return parts.join(' · ')
}
