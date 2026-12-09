import { z } from 'zod'
import { normaliseCode, normalisePhone } from '@/features/checkout/phone'

export const recipientSchema = z
  .object({
    channel: z.enum(['email', 'whatsapp']),
    address: z.string().trim().min(1, 'Enter an email address or a phone number.'),
  })
  .superRefine((v, ctx) => {
    const a = v.address.trim()
    if (a === '') return
    if (v.channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a))
      ctx.addIssue({
        code: 'custom',
        path: ['address'],
        message: 'Enter an email address like you@example.com.',
      })
    if (v.channel === 'whatsapp' && !normalisePhone(a).ok)
      ctx.addIssue({
        code: 'custom',
        path: ['address'],
        message: 'Enter a phone number like 01712345678 or +8801712345678.',
      })
  })
export type RecipientValues = z.infer<typeof recipientSchema>

/** What the API takes: an email as typed, a phone as E.164. */
export function toRecipientBody(v: RecipientValues): {
  channel: 'email' | 'whatsapp'
  address: string
} {
  if (v.channel === 'email') return { channel: 'email', address: v.address.trim() }
  const p = normalisePhone(v.address)
  return { channel: 'whatsapp', address: p.ok ? p.e164 : v.address.trim() }
}

export const codeSchema = z.object({
  code: z.string().refine((v) => normaliseCode(v) !== null, 'Enter the 6-digit code.'),
})

export const toCodeBody = (code: string) => ({ code: normaliseCode(code) ?? code })

export const RECIPIENT_LIMIT = 10
