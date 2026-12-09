import { z } from 'zod'
import { paisaToInput, parseCount, parsePaisa } from './money'
import type { CouponBody, CouponRow } from './types'

export const MAX_COUPON_REFS = 100
export const COUPON_TYPES = [
  { value: 'percentage', label: 'Percentage off' },
  { value: 'fixed', label: 'Fixed amount off' },
  { value: 'free_shipping', label: 'Free shipping' },
] as const

/** "10" -> 1000, "12.5" -> 1250, "0.01" -> 1 (basis points). Digits as text, no floats. Null if not 0.01-100. */
export function parsePercent(input: string): number | null {
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(input.trim().replace(/%$/, '').trim())
  if (!m) return null
  const bps = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0')
  return bps >= 1 && bps <= 10_000 ? bps : null
}

/** 1250 -> "12.5", 1000 -> "10". */
export function bpsToInput(bps: number): string {
  const whole = Math.trunc(bps / 100)
  const frac = bps % 100
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0').replace(/0$/, '')}`
}

/** Shop time is Bangladesh time (+06:00, no daylight saving). */
const OFFSET_MS = 6 * 3600_000

/** A `datetime-local` value (Bangladesh time) to the ISO text the API takes; null when empty. */
export function localToIso(local: string): string | null {
  const v = local.trim()
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00+06:00` : null
}

/** The API's UTC time back to a `datetime-local` value in Bangladesh time. */
export function isoToLocal(iso: string | null): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? '' : new Date(t + OFFSET_MS).toISOString().slice(0, 16)
}

const optionalCount = (label: string, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (parseCount(v, max) ?? 0) >= 1,
      `${label} must be a whole number from 1 to ${max.toLocaleString('en')}, or empty.`,
    )

const optionalMoney = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === '' || parsePaisa(v) !== null,
      `${label}: enter taka with at most two decimals, or leave empty.`,
    )

export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,40}$/, 'Use 3 to 40 letters, digits, dashes or underscores.'),
    type: z.enum(['percentage', 'fixed', 'free_shipping']),
    percent: z.string().trim(),
    amount: z.string().trim(),
    minSubtotal: optionalMoney('Minimum order'),
    maxDiscount: optionalMoney('Largest discount'),
    startsAt: z.string().trim(),
    endsAt: z.string().trim(),
    usageLimit: optionalCount('Total uses', 1_000_000_000),
    perCustomerLimit: optionalCount('Uses per customer', 1_000_000),
    appliesTo: z.enum(['all', 'products', 'categories']),
    productIds: z.array(z.string()),
    categoryIds: z.array(z.string()),
    status: z.enum(['active', 'disabled']),
  })
  .superRefine((v, ctx) => {
    const add = (path: keyof CouponFormValues, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })
    if (v.type === 'percentage' && parsePercent(v.percent) === null)
      add('percent', 'Enter a percentage from 0.01 to 100, like 10 or 12.5.')
    if (v.type === 'fixed') {
      const p = parsePaisa(v.amount)
      if (p === null || p < 1) add('amount', 'Enter an amount in taka, like 100 or 99.50.')
    }
    if (v.type === 'percentage' && v.maxDiscount !== '' && (parsePaisa(v.maxDiscount) ?? 0) < 1)
      add('maxDiscount', 'The largest discount must be more than ৳0.')
    if (v.startsAt !== '' && localToIso(v.startsAt) === null)
      add('startsAt', 'Enter a date and time.')
    if (v.endsAt !== '' && localToIso(v.endsAt) === null) add('endsAt', 'Enter a date and time.')
    const s = localToIso(v.startsAt)
    const e = localToIso(v.endsAt)
    if (s && e && new Date(e) <= new Date(s)) add('endsAt', 'The end must be after the start.')
    if (v.appliesTo === 'products' && v.productIds.length === 0)
      add('productIds', 'Choose at least one product.')
    if (v.appliesTo === 'categories' && v.categoryIds.length === 0)
      add('categoryIds', 'Choose at least one category.')
    if (v.productIds.length > MAX_COUPON_REFS || v.categoryIds.length > MAX_COUPON_REFS)
      add(
        v.appliesTo === 'products' ? 'productIds' : 'categoryIds',
        `Choose at most ${MAX_COUPON_REFS}.`,
      )
  })
export type CouponFormValues = z.infer<typeof couponSchema>

export const emptyCouponForm: CouponFormValues = {
  code: '',
  type: 'percentage',
  percent: '',
  amount: '',
  minSubtotal: '',
  maxDiscount: '',
  startsAt: '',
  endsAt: '',
  usageLimit: '',
  perCustomerLimit: '',
  appliesTo: 'all',
  productIds: [],
  categoryIds: [],
  status: 'active',
}

export function couponFormValues(c: CouponRow): CouponFormValues {
  return {
    code: c.code,
    type: c.type,
    percent: c.type === 'percentage' ? bpsToInput(c.value) : '',
    amount: c.type === 'fixed' ? paisaToInput(c.value) : '',
    minSubtotal: paisaToInput(c.minSubtotal),
    maxDiscount: paisaToInput(c.maxDiscount),
    startsAt: isoToLocal(c.startsAt),
    endsAt: isoToLocal(c.endsAt),
    usageLimit: c.usageLimit === null ? '' : String(c.usageLimit),
    perCustomerLimit: c.perCustomerLimit === null ? '' : String(c.perCustomerLimit),
    appliesTo: c.appliesTo,
    productIds: c.productIds,
    categoryIds: c.categoryIds,
    status: c.status,
  }
}

/**
 * The whole coupon as the API takes it (create and update send the same shape; the API checks the
 * merged result). Money is paisa, a percentage is basis points, fields that do not fit the type
 * are cleared so a switch from percentage to fixed never leaves a stale cap behind.
 */
export function toCouponBody(v: CouponFormValues): CouponBody {
  const value =
    v.type === 'percentage'
      ? (parsePercent(v.percent) as number)
      : v.type === 'fixed'
        ? (parsePaisa(v.amount) as number)
        : 0
  return {
    code: v.code.trim(),
    type: v.type,
    value,
    minSubtotal: v.minSubtotal === '' ? null : parsePaisa(v.minSubtotal),
    maxDiscount: v.type === 'percentage' && v.maxDiscount !== '' ? parsePaisa(v.maxDiscount) : null,
    startsAt: localToIso(v.startsAt),
    endsAt: localToIso(v.endsAt),
    usageLimit: v.usageLimit === '' ? null : parseCount(v.usageLimit),
    perCustomerLimit: v.perCustomerLimit === '' ? null : parseCount(v.perCustomerLimit),
    appliesTo: v.appliesTo,
    productIds: v.appliesTo === 'products' ? v.productIds : [],
    categoryIds: v.appliesTo === 'categories' ? v.categoryIds : [],
    status: v.status,
  }
}

/** A line for the list: "10% off", "৳100 off", "Free shipping". */
export function describeDiscount(
  c: Pick<CouponRow, 'type' | 'value'>,
  formatMoney: (p: number) => string,
): string {
  if (c.type === 'free_shipping') return 'Free shipping'
  if (c.type === 'percentage') return `${bpsToInput(c.value)}% off`
  return `${formatMoney(c.value)} off`
}
