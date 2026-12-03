import 'server-only'
import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { publicEnv } from '@/lib/env/public'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { routing } from '@/i18n/routing'
import { customerCookies, safeCustomerNext } from './customer'
import { customerSignIn, type SignInKind } from './customer-api'
import { apiFailure, errorBody, json, rejectForeignOrigin } from './handler-utils'

const locale = z.enum(routing.locales).default(routing.defaultLocale)
const cartToken = z.string().min(8).max(200).optional()
const next = z.string().max(2000).optional()
const email = z.string().trim().min(3).max(254)
const phone = z.string().trim().min(6).max(20)
const password = z.string().min(1).max(128)

const loginBody = z
  .object({ email: email.optional(), phone: phone.optional(), password, cartToken, next })
  .refine((v) => Boolean(v.email) !== Boolean(v.phone), { message: 'email or phone' })

const registerBody = z
  .object({
    email: email.optional(),
    phone: phone.optional(),
    password: password.min(10),
    name: z.string().trim().min(1).max(120),
    acceptsMarketing: z.boolean().optional(),
    whatsappOptIn: z.boolean().optional(),
    locale,
    cartToken,
    next,
  })
  .refine((v) => Boolean(v.email || v.phone), { message: 'email or phone' })

const otpBody = z.object({
  phone,
  code: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/),
  name: z.string().trim().min(1).max(120).optional(),
  cartToken,
  next,
})

/**
 * Login, register and OTP verification. The browser sends the guest cart token in the body
 * (it lives in localStorage); it goes on to the API as `X-Cart-Token`. The answer carries the
 * customer and never a token: those become httpOnly cookies here.
 */
export async function signInHandler(request: NextRequest, kind: SignInKind) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign
  const raw = await request.json().catch(() => null)
  const schema = kind === 'login' ? loginBody : kind === 'register' ? registerBody : otpBody
  const parsed = schema.safeParse(raw)
  if (!parsed.success)
    return json(errorBody('VALIDATION_ERROR', 'Check the details you entered.'), 400)
  const {
    cartToken: guestCart,
    next: wanted,
    ...fields
  } = parsed.data as {
    cartToken?: string
    next?: string
    locale?: string
  } & Record<string, unknown>
  // The verification email links back to our own page, in the language the shopper uses.
  const { locale: lang, ...rest } = fields
  const body: Record<string, unknown> =
    kind === 'register'
      ? { ...rest, returnUrl: `${publicEnv.siteUrl}/${String(lang)}/account/verify-email` }
      : rest

  try {
    const { session, cart } = await customerSignIn(kind, body, guestCart)
    return json(
      { ok: true, customer: session.customer, cart, next: safeCustomerNext(wanted) },
      kind === 'register' ? 201 : 200,
      customerCookies(session),
    )
  } catch (error) {
    if (!(error instanceof HaatbaseError)) throw error
    return apiFailure(error)
  }
}
