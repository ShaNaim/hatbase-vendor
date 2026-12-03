import { z } from 'zod'
import { isDistrict } from '@/features/checkout/districts'
import { normaliseCode, normalisePhone, toAsciiDigits } from '@/features/checkout/phone'

/** Messages are keys in the `Account` namespace; the forms translate them. */
const optionalEmail = z
  .string()
  .trim()
  .refine((v) => v === '' || z.email().safeParse(v).success, { message: 'emailInvalid' })
const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === '' || normalisePhone(v).ok, { message: 'phoneInvalid' })

/** What a shopper typed in "email or phone": which one it is, normalised. */
export type Identifier = { email: string } | { phone: string } | null

export function parseIdentifier(raw: string): Identifier {
  const text = raw.trim()
  if (text === '') return null
  if (text.includes('@')) return z.email().safeParse(text).success ? { email: text } : null
  const phone = normalisePhone(text)
  return phone.ok ? { phone: phone.e164 } : null
}

export const loginSchema = z.object({
  identifier: z
    .string()
    .refine((v) => parseIdentifier(v) !== null, { message: 'identifierInvalid' }),
  password: z.string().min(1, { message: 'passwordRequired' }),
})
export type LoginValues = z.infer<typeof loginSchema>

export const codeRequestSchema = z.object({
  phone: z.string().refine((v) => normalisePhone(v).ok, { message: 'phoneInvalid' }),
})
export const codeVerifySchema = z.object({
  code: z.string().refine((v) => normaliseCode(v) !== null, { message: 'codeInvalid' }),
  name: z.string().trim().max(120, { message: 'tooLong' }),
})

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, { message: 'nameRequired' }).max(120, { message: 'tooLong' }),
    email: optionalEmail,
    phone: optionalPhone,
    password: z.string().min(10, { message: 'passwordShort' }).max(128, { message: 'tooLong' }),
    acceptsMarketing: z.boolean(),
    whatsappOptIn: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.email === '' && v.phone === '')
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'contactNeeded' })
  })
export type RegisterValues = z.infer<typeof registerSchema>

export const forgotSchema = z.object({
  email: z
    .string()
    .trim()
    .refine((v) => z.email().safeParse(v).success, { message: 'emailInvalid' }),
})

export const resetSchema = z.object({
  token: z.string().trim().min(1, { message: 'tokenRequired' }).max(600),
  password: z.string().min(10, { message: 'passwordShort' }).max(128, { message: 'tooLong' }),
})
export const verifySchema = z.object({
  token: z.string().trim().min(1, { message: 'tokenRequired' }).max(600),
})

export const profileSchema = z.object({
  name: z.string().trim().min(1, { message: 'nameRequired' }).max(120, { message: 'tooLong' }),
  email: optionalEmail,
  currentPassword: z.string().max(128),
  locale: z.enum(['', 'en', 'bn']),
  acceptsMarketing: z.boolean(),
  whatsappOptIn: z.boolean(),
})
export type ProfileValues = z.infer<typeof profileSchema>

export const addressSchema = z.object({
  label: z.string().trim().max(60, { message: 'tooLong' }),
  name: z.string().trim().min(2, { message: 'nameRequired' }).max(120, { message: 'tooLong' }),
  phone: z.string().refine((v) => normalisePhone(v).ok, { message: 'phoneInvalid' }),
  line1: z.string().trim().min(3, { message: 'addressRequired' }).max(200, { message: 'tooLong' }),
  line2: z.string().trim().max(200, { message: 'tooLong' }),
  area: z.string().trim().max(120, { message: 'tooLong' }),
  district: z.string().refine(isDistrict, { message: 'districtRequired' }),
  postalCode: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}$/.test(toAsciiDigits(v)), { message: 'postalInvalid' }),
  isDefault: z.boolean(),
})
export type AddressValues = z.infer<typeof addressSchema>

export const emptyAddress: AddressValues = {
  label: '',
  name: '',
  phone: '',
  line1: '',
  line2: '',
  area: '',
  district: '',
  postalCode: '',
  isDefault: false,
}

/** The request body for the API, with the phone in E.164 and empty optionals left out. */
export function toAddressInput(v: AddressValues) {
  const phone = normalisePhone(v.phone)
  if (!phone.ok) return null
  return {
    label: v.label || null,
    name: v.name,
    phone: phone.e164,
    line1: v.line1,
    line2: v.line2 || null,
    area: v.area || null,
    district: v.district,
    postalCode: v.postalCode ? toAsciiDigits(v.postalCode) : null,
    country: 'BD',
    isDefault: v.isDefault,
  }
}

/** The form values for an address the API gave us (a phone comes back in E.164; show it as typed). */
export function fromAddress(a: {
  label: string | null
  name: string
  phone: string
  line1: string
  line2: string | null
  area: string | null
  district: string
  postalCode: string | null
  isDefault: boolean
}): AddressValues {
  return {
    label: a.label ?? '',
    name: a.name,
    phone: a.phone,
    line1: a.line1,
    line2: a.line2 ?? '',
    area: a.area ?? '',
    district: a.district,
    postalCode: a.postalCode ?? '',
    isDefault: a.isDefault,
  }
}
