import { z } from 'zod'
import type { CustomerDetail, CustomerPatch } from './types'

export const MAX_TAGS = 50
export const MAX_TAG_LENGTH = 40

/** "vip, gift buyer,vip" -> ["vip", "gift buyer"]: trimmed, no empties, no repeats (case-blind). */
export function parseTags(input: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of input.split(',')) {
    const tag = raw.trim()
    const key = tag.toLowerCase()
    if (tag && !seen.has(key)) {
      seen.add(key)
      out.push(tag)
    }
  }
  return out
}

export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Use at most 120 characters.'),
  tags: z.string().superRefine((v, ctx) => {
    const tags = parseTags(v)
    if (tags.length > MAX_TAGS)
      ctx.addIssue({ code: 'custom', message: `Use at most ${MAX_TAGS} tags.` })
    if (tags.some((t) => t.length > MAX_TAG_LENGTH))
      ctx.addIssue({
        code: 'custom',
        message: `Each tag can have at most ${MAX_TAG_LENGTH} characters.`,
      })
  }),
  note: z.string().trim().max(2000, 'Use at most 2000 characters.'),
  acceptsMarketing: z.boolean(),
  status: z.enum(['active', 'disabled']),
})
export type CustomerFormValues = z.infer<typeof customerSchema>

export function customerFormValues(c: CustomerDetail): CustomerFormValues {
  return {
    name: c.name,
    tags: c.tags.join(', '),
    note: c.note ?? '',
    acceptsMarketing: c.acceptsMarketing,
    status: c.status,
  }
}

/** Only what the API lets staff change; an emptied note is sent as null. */
export function toCustomerPatch(v: CustomerFormValues): CustomerPatch {
  return {
    name: v.name.trim(),
    tags: parseTags(v.tags),
    note: v.note.trim() === '' ? null : v.note.trim(),
    acceptsMarketing: v.acceptsMarketing,
    status: v.status,
  }
}

/** Disabling signs the customer out everywhere and blocks login: ask first. */
export const needsDisableConfirm = (
  current: CustomerDetail['status'],
  next: CustomerFormValues['status'],
) => current === 'active' && next === 'disabled'
