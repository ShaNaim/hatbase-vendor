import { z } from 'zod'
import { paisaToInput, parseCount, parsePaisa } from './money'
import type { VariantFields } from './product-logic'
import type { Variant } from './types'

export const variantFormSchema = z
  .object({
    price: z
      .string()
      .trim()
      .refine((v) => parsePaisa(v) !== null, 'Enter a price in taka, such as 450 or 450.50.'),
    compareAtPrice: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || parsePaisa(v) !== null,
        'Enter taka, such as 600, or leave empty.',
      ),
    sku: z.string().trim().max(64, 'Use at most 64 characters.'),
    barcode: z.string().trim().max(64, 'Use at most 64 characters.'),
    weightGrams: z
      .string()
      .trim()
      .refine((v) => v === '' || parseCount(v) !== null, 'Enter whole grams, or leave empty.'),
    lowStockThreshold: z
      .string()
      .trim()
      .refine((v) => parseCount(v) !== null, 'Enter a whole number.'),
    trackInventory: z.boolean(),
    allowBackorder: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const price = parsePaisa(v.price)
    const compare = v.compareAtPrice ? parsePaisa(v.compareAtPrice) : null
    if (price !== null && compare !== null && compare <= price)
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPrice'],
        message: 'Must be higher than the price.',
      })
  })

export type VariantFormValues = z.infer<typeof variantFormSchema>

export function variantFormValues(v: Variant): VariantFormValues {
  return {
    price: paisaToInput(v.price),
    compareAtPrice: paisaToInput(v.compareAtPrice),
    sku: v.sku ?? '',
    barcode: v.barcode ?? '',
    weightGrams: v.weightGrams === null ? '' : String(v.weightGrams),
    lowStockThreshold: String(v.lowStockThreshold),
    trackInventory: v.trackInventory,
    allowBackorder: v.allowBackorder,
  }
}

/** The typed values as integers, ready to compare with the variant (`diffVariant`) or send. */
export function variantFieldsOf(v: VariantFormValues): VariantFields {
  return {
    price: parsePaisa(v.price) as number,
    compareAtPrice: v.compareAtPrice ? parsePaisa(v.compareAtPrice) : null,
    sku: v.sku === '' ? null : v.sku,
    barcode: v.barcode === '' ? null : v.barcode,
    weightGrams: v.weightGrams === '' ? null : parseCount(v.weightGrams),
    lowStockThreshold: parseCount(v.lowStockThreshold) as number,
    trackInventory: v.trackInventory,
    allowBackorder: v.allowBackorder,
  }
}

/** The body of `POST variants` for a new combination. Stock starts at zero; adjust it afterwards. */
export const newVariantSchema = z.object({
  price: z
    .string()
    .trim()
    .refine((v) => parsePaisa(v) !== null, 'Enter a price in taka, such as 450 or 450.50.'),
  sku: z.string().trim().max(64, 'Use at most 64 characters.'),
})
export type NewVariantValues = z.infer<typeof newVariantSchema>
