import { z } from 'zod'
import { isDistrict } from '@/features/checkout/districts'
import { normalisePhone, toAsciiDigits } from '@/features/checkout/phone'
import { parsePaisa } from './money'
import type { ManualOrderBody } from './types'

/** One row of the order being built. The API prices it from the catalogue; this is only for show. */
export type OrderLine = {
  variantId: string
  productTitle: string
  variantTitle: string
  sku: string | null
  /** Paisa, as the catalogue has it now (the API prices the order itself). */
  unitPrice: number
  stock: number
  trackInventory: boolean
  quantity: number
}

export const MAX_LINE_QUANTITY = 999
export const MAX_LINES = 50

export function addLine(
  lines: readonly OrderLine[],
  line: Omit<OrderLine, 'quantity'>,
): OrderLine[] {
  const at = lines.findIndex((l) => l.variantId === line.variantId)
  if (at >= 0)
    return lines.map((l, i) =>
      i === at ? { ...l, quantity: Math.min(l.quantity + 1, MAX_LINE_QUANTITY) } : l,
    )
  if (lines.length >= MAX_LINES) return [...lines]
  return [...lines, { ...line, quantity: 1 }]
}

/** Quantity from a text box; anything that is not a whole number from 1 up keeps the old value. */
export function setQuantity(
  lines: readonly OrderLine[],
  variantId: string,
  input: string,
): OrderLine[] {
  const text = toAsciiDigits(input).trim()
  const n = /^\d{1,3}$/.test(text) ? Number(text) : NaN
  if (!Number.isInteger(n) || n < 1) return [...lines]
  return lines.map((l) =>
    l.variantId === variantId ? { ...l, quantity: Math.min(n, MAX_LINE_QUANTITY) } : l,
  )
}

export const removeLine = (lines: readonly OrderLine[], variantId: string): OrderLine[] =>
  lines.filter((l) => l.variantId !== variantId)

/** Lines asking for more than the shelf holds (a warning only: backorders and the API decide). */
export const overStock = (l: OrderLine) => l.trackInventory && l.quantity > l.stock

export const manualOrderSchema = z
  .object({
    phone: z.string().superRefine((value, ctx) => {
      if (value.trim() === '')
        ctx.addIssue({ code: 'custom', message: 'Enter the customer’s phone number.' })
      else if (!normalisePhone(value).ok)
        ctx.addIssue({
          code: 'custom',
          message: 'Enter a Bangladesh mobile number, like 01712345678.',
        })
    }),
    email: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || z.email().safeParse(v).success,
        'Enter a valid email address, or leave it empty.',
      ),
    name: z
      .string()
      .trim()
      .min(2, 'Enter the customer’s name.')
      .max(120, 'Use at most 120 characters.'),
    line1: z
      .string()
      .trim()
      .min(3, 'Enter the street address.')
      .max(200, 'Use at most 200 characters.'),
    line2: z.string().trim().max(200, 'Use at most 200 characters.'),
    area: z.string().trim().max(120, 'Use at most 120 characters.'),
    postalCode: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^\d{4}$/.test(toAsciiDigits(v)),
        'A postal code has four digits.',
      ),
    district: z.string().refine(isDistrict, 'Choose a district.'),
    /** A rate id, or `manual` to type the shipping charge by hand. */
    shipping: z.string().min(1, 'Choose a shipping rate or enter the charge.'),
    shippingAmount: z.string().trim(),
    couponCode: z
      .string()
      .trim()
      .refine((v) => v === '' || /^[A-Za-z0-9_-]{3,40}$/.test(v), 'That is not a coupon code.'),
    customerNote: z.string().trim().max(500, 'Use at most 500 characters.'),
    whatsappOptIn: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.shipping === 'manual' && parsePaisa(v.shippingAmount) === null)
      ctx.addIssue({
        code: 'custom',
        path: ['shippingAmount'],
        message: 'Enter the shipping charge in taka (0 for free).',
      })
  })
export type ManualOrderValues = z.infer<typeof manualOrderSchema>

export const emptyManualOrder: ManualOrderValues = {
  phone: '',
  email: '',
  name: '',
  line1: '',
  line2: '',
  area: '',
  postalCode: '',
  district: '',
  shipping: '',
  shippingAmount: '',
  couponCode: '',
  customerNote: '',
  whatsappOptIn: false,
}

/** The body for `POST /orders`: cash on delivery, a guest order for this contact. Null when the phone is not valid. */
export function toManualOrderBody(
  v: ManualOrderValues,
  lines: readonly OrderLine[],
): ManualOrderBody | null {
  const phone = normalisePhone(v.phone)
  if (!phone.ok || lines.length === 0) return null
  return {
    items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
    contact: { phone: phone.e164, ...(v.email ? { email: v.email } : {}) },
    shippingAddress: {
      name: v.name.trim(),
      phone: phone.e164,
      line1: v.line1.trim(),
      ...(v.line2 ? { line2: v.line2 } : {}),
      ...(v.area ? { area: v.area } : {}),
      district: v.district,
      ...(v.postalCode ? { postalCode: toAsciiDigits(v.postalCode) } : {}),
      country: 'BD',
    },
    ...(v.shipping === 'manual'
      ? { shippingAmount: parsePaisa(v.shippingAmount) as number }
      : { shippingRateId: v.shipping }),
    paymentMethod: 'cod',
    ...(v.couponCode ? { couponCode: v.couponCode } : {}),
    ...(v.customerNote ? { customerNote: v.customerNote } : {}),
    whatsappOptIn: v.whatsappOptIn,
  }
}
