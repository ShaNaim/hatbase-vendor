import { z } from 'zod'

/**
 * The form and the `pnpm request-access` script share this schema. Its limits
 * mirror `POST /v1/public/access-requests` in the API's OpenAPI document.
 *
 * There is no captcha field on purpose: the API accepts an optional
 * `captchaToken` "when a captcha is enabled", but this demo has no captcha
 * widget, so a deployment that turns captcha on will reject these requests.
 */
export const LIMITS = {
  businessName: { min: 2, max: 200 },
  contactName: { min: 2, max: 120 },
  email: { max: 254 },
  website: { max: 300 },
  intendedUse: { min: 20, max: 2000 },
  expectedProductCount: { min: 0, max: 10_000_000 },
  planSlug: { min: 2, max: 60 },
} as const

/** Same pattern the API uses for `email`. */
export const EMAIL_PATTERN =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/
/** E.164: a plus, then 7 to 15 digits, not starting with 0. */
export const PHONE_PATTERN = /^\+[1-9]\d{6,14}$/

export type ValidationMessages = {
  required: string
  tooShort: (min: number) => string
  tooLong: (max: number) => string
  email: string
  phone: string
  url: string
  count: string
  countRange: (min: number, max: number) => string
}

export const englishMessages: ValidationMessages = {
  required: 'This field is required.',
  tooShort: (min) => `Use at least ${min} characters.`,
  tooLong: (max) => `Use at most ${max} characters.`,
  email: 'Enter a valid email address.',
  phone: 'Enter the number with country code, for example +8801712345678.',
  url: 'Enter a web address such as https://example.com.',
  count: 'Enter a whole number.',
  countRange: (min, max) => `Enter a number from ${min} to ${max}.`,
}

/** Spaces, dashes, dots and brackets are fine when typing a phone number. */
export const cleanPhone = (value: string) => value.replace(/[\s\-.()]/g, '')

/** Adds https:// when someone types `matiandmoni.example`. */
export function normalizeWebsite(value: string): string {
  const v = value.trim()
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`
}

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')
  } catch {
    return false
  }
}

export function createAccessRequestSchema(m: ValidationMessages = englishMessages) {
  const text = (min: number, max: number) =>
    z
      .string({ error: m.required })
      .trim()
      .min(1, { error: m.required })
      .min(min, { error: m.tooShort(min) })
      .max(max, { error: m.tooLong(max) })

  const phone = z
    .string({ error: m.required })
    .transform(cleanPhone)
    .pipe(z.string().regex(PHONE_PATTERN, { error: m.phone }))

  // Form inputs are strings; the payload gets real numbers and no empty strings.
  return z.object({
    businessName: text(LIMITS.businessName.min, LIMITS.businessName.max),
    contactName: text(LIMITS.contactName.min, LIMITS.contactName.max),
    email: z
      .string({ error: m.required })
      .trim()
      .min(1, { error: m.required })
      .max(LIMITS.email.max, { error: m.tooLong(LIMITS.email.max) })
      .regex(EMAIL_PATTERN, { error: m.email }),
    phone: z.string({ error: m.required }).trim().min(1, { error: m.required }).pipe(phone),
    whatsapp: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? cleanPhone(v) : undefined))
      .pipe(z.string().regex(PHONE_PATTERN, { error: m.phone }).optional()),
    website: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? normalizeWebsite(v) : undefined))
      .pipe(
        z
          .string()
          .max(LIMITS.website.max, { error: m.tooLong(LIMITS.website.max) })
          .refine(isHttpUrl, { error: m.url })
          .optional(),
      ),
    intendedUse: text(LIMITS.intendedUse.min, LIMITS.intendedUse.max),
    expectedProductCount: z
      .union([z.string(), z.number()], { error: m.required })
      .transform((v) => (typeof v === 'string' ? v.trim() : String(v)))
      .pipe(
        z
          .string()
          .min(1, { error: m.required })
          .regex(/^\d+$/, { error: m.count })
          .transform(Number)
          .pipe(
            z
              .number()
              .min(LIMITS.expectedProductCount.min, {
                error: m.countRange(
                  LIMITS.expectedProductCount.min,
                  LIMITS.expectedProductCount.max,
                ),
              })
              .max(LIMITS.expectedProductCount.max, {
                error: m.countRange(
                  LIMITS.expectedProductCount.min,
                  LIMITS.expectedProductCount.max,
                ),
              }),
          ),
      ),
    planSlug: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || undefined)
      .pipe(z.string().min(LIMITS.planSlug.min).max(LIMITS.planSlug.max).optional()),
  })
}

export type AccessRequestInput = z.input<ReturnType<typeof createAccessRequestSchema>>
export type AccessRequestPayload = z.output<ReturnType<typeof createAccessRequestSchema>>
export type AccessRequestField = keyof AccessRequestPayload

export const ACCESS_REQUEST_FIELDS: readonly AccessRequestField[] = [
  'businessName',
  'contactName',
  'email',
  'phone',
  'whatsapp',
  'website',
  'intendedUse',
  'expectedProductCount',
  'planSlug',
]
