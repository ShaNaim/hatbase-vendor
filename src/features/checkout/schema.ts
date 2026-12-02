import { z } from 'zod'
import { isDistrict } from './districts'
import { normalisePhone, toAsciiDigits } from './phone'
import type { CheckoutBody } from '@/features/cart/types'

/** Messages are keys in `Checkout.errors`; the form translates them. */
export const checkoutSchema = z.object({
  phone: z.string().superRefine((value, ctx) => {
    if (value.trim() === '') ctx.addIssue({ code: 'custom', message: 'phoneRequired' })
    else if (!normalisePhone(value).ok) ctx.addIssue({ code: 'custom', message: 'phoneInvalid' })
  }),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.email().safeParse(v).success, { message: 'emailInvalid' }),
  whatsappOptIn: z.boolean(),
  name: z.string().trim().min(2, { message: 'nameRequired' }).max(120, { message: 'tooLong' }),
  line1: z.string().trim().min(3, { message: 'addressRequired' }).max(200, { message: 'tooLong' }),
  line2: z.string().trim().max(200, { message: 'tooLong' }),
  area: z.string().trim().max(120, { message: 'tooLong' }),
  postalCode: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}$/.test(toAsciiDigits(v)), { message: 'postalInvalid' }),
  district: z.string().refine(isDistrict, { message: 'districtRequired' }),
  shippingRateId: z.string().min(1, { message: 'rateRequired' }),
  paymentMethod: z.string().min(1, { message: 'paymentRequired' }),
  customerNote: z.string().trim().max(500, { message: 'noteTooLong' }),
})

export type CheckoutValues = z.infer<typeof checkoutSchema>

export const emptyValues: CheckoutValues = {
  phone: '',
  email: '',
  whatsappOptIn: false,
  name: '',
  line1: '',
  line2: '',
  area: '',
  postalCode: '',
  district: '',
  shippingRateId: '',
  paymentMethod: '',
  customerNote: '',
}

const draftKey = (pk: string) => `haatbase.checkout-draft.${pk}`

/** The form is kept in sessionStorage so a reload does not lose it (cleared on success). */
export function loadDraft(pk: string): Partial<CheckoutValues> | null {
  try {
    const raw = sessionStorage.getItem(draftKey(pk))
    if (!raw) return null
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null) return null
    const out: Record<string, unknown> = {}
    for (const [k, def] of Object.entries(emptyValues)) {
      const got = (v as Record<string, unknown>)[k]
      if (typeof got === typeof def) out[k] = got
    }
    return out as Partial<CheckoutValues>
  } catch {
    return null
  }
}

export function saveDraft(pk: string, values: CheckoutValues): void {
  try {
    sessionStorage.setItem(draftKey(pk), JSON.stringify(values))
  } catch {
    // Not saved.
  }
}

export function clearDraft(pk: string): void {
  try {
    sessionStorage.removeItem(draftKey(pk))
  } catch {
    // Nothing to clear.
  }
}

/** Builds the request body the API takes. The phone is converted to E.164 here. */
export function toRequestBody(
  v: CheckoutValues,
  extras: { returnUrl?: string },
): CheckoutBody | null {
  const phone = normalisePhone(v.phone)
  if (!phone.ok) return null
  return {
    contact: { phone: phone.e164, ...(v.email ? { email: v.email } : {}) },
    shippingAddress: {
      name: v.name,
      phone: phone.e164,
      line1: v.line1,
      ...(v.line2 ? { line2: v.line2 } : {}),
      ...(v.area ? { area: v.area } : {}),
      district: v.district,
      ...(v.postalCode ? { postalCode: toAsciiDigits(v.postalCode) } : {}),
      country: 'BD',
    },
    shippingRateId: v.shippingRateId,
    paymentMethod: v.paymentMethod as 'cod' | 'online',
    ...(v.customerNote ? { customerNote: v.customerNote } : {}),
    whatsappOptIn: v.whatsappOptIn,
    ...(extras.returnUrl ? { returnUrl: extras.returnUrl } : {}),
  }
}
