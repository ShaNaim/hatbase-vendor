import { z } from 'zod'
import { parseCount, parseSignedCount } from './money'
import type { StockAdjust } from './types'

export const REASONS = [
  { value: 'adjustment', label: 'Correction or count' },
  { value: 'return_restock', label: 'Returned to stock' },
  { value: 'import', label: 'Received or imported' },
] as const

export const stockSchema = z
  .object({
    mode: z.enum(['delta', 'set']),
    amount: z.string().trim(),
    reason: z.enum(['adjustment', 'return_restock', 'import']),
    note: z.string().trim().max(500, 'Use at most 500 characters.'),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'delta') {
      const n = parseSignedCount(v.amount)
      if (n === null)
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message: 'Enter a whole number, such as 5 or -3.',
        })
      else if (n === 0)
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message: 'Zero changes nothing. Enter 5 to add or -3 to remove.',
        })
    } else if (parseCount(v.amount) === null)
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Enter a whole number, zero or more.',
      })
  })

export type StockValues = z.infer<typeof stockSchema>

/** The stock a change would leave, or null while the amount is not a valid number. */
export function previewStock(
  current: number,
  v: Pick<StockValues, 'mode' | 'amount'>,
): number | null {
  if (v.mode === 'set') return parseCount(v.amount)
  const d = parseSignedCount(v.amount)
  return d === null ? null : current + d
}

export function toAdjustBody(variantId: string, v: StockValues): StockAdjust {
  const base = { variantId, reason: v.reason, ...(v.note ? { note: v.note } : {}) }
  return v.mode === 'set'
    ? { ...base, set: parseCount(v.amount) as number }
    : { ...base, delta: parseSignedCount(v.amount) as number }
}
