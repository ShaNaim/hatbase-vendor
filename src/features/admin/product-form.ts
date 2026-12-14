import { z } from 'zod'
import { paisaToInput, parseCount, parsePaisa } from './money'
import { parseTags, SLUG } from './product-logic'
import { translationsPatch } from './settings-common'
import type { ProductCreate, ProductDetail, ProductPatch } from './types'

/**
 * The product details form. Numbers are typed as text and checked here with the exact parsers
 * (`parsePaisa`, `parseCount`), so paisa never goes through a float. `simple` means the product
 * has no options, so the one hidden variant's fields (price, stock, SKU...) are part of the form.
 */
export function productFormSchema(simple: boolean) {
  const optionalMoney = (label: string) =>
    z
      .string()
      .trim()
      .refine(
        (v) => v === '' || parsePaisa(v) !== null,
        `${label} must be taka, such as 450 or 450.50.`,
      )
  const optionalCount = (label: string) =>
    z
      .string()
      .trim()
      .refine((v) => v === '' || parseCount(v) !== null, `${label} must be a whole number.`)
  return z
    .object({
      title: z.string().trim().min(1, 'Enter a title.').max(200, 'Use at most 200 characters.'),
      slug: z
        .string()
        .trim()
        .max(80, 'Use at most 80 characters.')
        .refine(
          (v) => v === '' || SLUG.test(v),
          'Use lowercase letters, digits and single dashes.',
        ),
      status: z.enum(['draft', 'active', 'archived']),
      descriptionHtml: z.string().max(100_000, 'That description is too long.'),
      tags: z.string().max(1000),
      categoryIds: z.array(z.string()),
      seoTitle: z.string().trim().max(120, 'Use at most 120 characters.'),
      seoDescription: z.string().trim().max(320, 'Use at most 320 characters.'),
      bnTitle: z.string().trim().max(200, 'Use at most 200 characters.'),
      bnDescription: z.string().max(100_000),
      price: simple
        ? z
            .string()
            .trim()
            .refine((v) => parsePaisa(v) !== null, 'Enter a price in taka, such as 450 or 450.50.')
        : z.string(),
      compareAtPrice: simple ? optionalMoney('The compare-at price') : z.string(),
      costPrice: simple ? optionalMoney('The cost') : z.string(),
      sku: z.string().trim().max(64, 'Use at most 64 characters.'),
      barcode: z.string().trim().max(64, 'Use at most 64 characters.'),
      stock: simple ? optionalCount('Stock') : z.string(),
      lowStockThreshold: simple ? optionalCount('The low-stock level') : z.string(),
      weightGrams: simple ? optionalCount('Weight') : z.string(),
      trackInventory: z.boolean(),
      allowBackorder: z.boolean(),
    })
    .superRefine((v, ctx) => {
      if (!simple) return
      const price = parsePaisa(v.price)
      const compare = v.compareAtPrice ? parsePaisa(v.compareAtPrice) : null
      if (price !== null && compare !== null && compare <= price)
        ctx.addIssue({
          code: 'custom',
          path: ['compareAtPrice'],
          message: 'The compare-at price must be higher than the price.',
        })
    })
}

export type ProductFormValues = z.infer<ReturnType<typeof productFormSchema>>

export const emptyProductForm: ProductFormValues = {
  title: '',
  slug: '',
  status: 'draft',
  descriptionHtml: '',
  tags: '',
  categoryIds: [],
  seoTitle: '',
  seoDescription: '',
  bnTitle: '',
  bnDescription: '',
  price: '',
  compareAtPrice: '',
  costPrice: '',
  sku: '',
  barcode: '',
  stock: '0',
  lowStockThreshold: '5',
  weightGrams: '',
  trackInventory: true,
  allowBackorder: false,
}

/** The form's starting values for an existing product. */
export function formValuesOf(p: ProductDetail): ProductFormValues {
  const seo = p.seo as { title?: string | null; description?: string | null }
  const bn = (p.translations as Record<string, { title?: string; description?: string }>).bn ?? {}
  const v = p.variants.find((x) => x.isDefault)
  return {
    title: p.title,
    slug: p.slug,
    status: p.status,
    descriptionHtml: p.descriptionHtml ?? '',
    tags: p.tags.join(', '),
    categoryIds: p.categories.map((c) => c.id),
    seoTitle: seo.title ?? '',
    seoDescription: seo.description ?? '',
    bnTitle: bn.title ?? '',
    bnDescription: bn.description ?? '',
    price: paisaToInput(p.price),
    compareAtPrice: paisaToInput(p.compareAtPrice),
    costPrice: paisaToInput(p.costPrice),
    sku: p.sku ?? '',
    barcode: v?.barcode ?? '',
    stock: p.stock === null ? '' : String(p.stock),
    lowStockThreshold: v ? String(v.lowStockThreshold) : '5',
    weightGrams: p.weightGrams === null ? '' : String(p.weightGrams),
    trackInventory: p.trackInventory ?? true,
    allowBackorder: p.allowBackorder ?? false,
  }
}

const orNull = (s: string) => (s === '' ? null : s)

/** Fields shared by create and update. An update passes the product, so cleared Bengali text goes. */
function shared(
  v: ProductFormValues,
  multiLanguage: boolean,
  current?: Pick<ProductDetail, 'translations'>,
) {
  return {
    title: v.title,
    status: v.status,
    descriptionHtml: v.descriptionHtml.trim() === '' ? null : v.descriptionHtml,
    tags: parseTags(v.tags),
    categoryIds: v.categoryIds,
    seo: { title: orNull(v.seoTitle), description: orNull(v.seoDescription) },
    ...translationsPatch(
      { title: v.bnTitle, description: v.bnDescription },
      multiLanguage,
      current?.translations,
    ),
  }
}

/** The default-variant fields, as integers (paisa, counts, grams). */
function variantFields(v: ProductFormValues) {
  return {
    price: parsePaisa(v.price) as number,
    compareAtPrice: v.compareAtPrice ? parsePaisa(v.compareAtPrice) : null,
    costPrice: v.costPrice ? parsePaisa(v.costPrice) : null,
    sku: orNull(v.sku),
    barcode: orNull(v.barcode),
    stock: v.stock ? (parseCount(v.stock) as number) : 0,
    lowStockThreshold: v.lowStockThreshold ? (parseCount(v.lowStockThreshold) as number) : 5,
    weightGrams: v.weightGrams ? parseCount(v.weightGrams) : null,
    trackInventory: v.trackInventory,
    allowBackorder: v.allowBackorder,
  }
}

export function toCreateBody(v: ProductFormValues, multiLanguage: boolean): ProductCreate {
  return {
    ...shared(v, multiLanguage),
    ...(v.slug ? { slug: v.slug } : {}),
    ...variantFields(v),
  } as ProductCreate
}

/**
 * The PATCH body. A product with options never sends the default-variant fields (the API refuses
 * them with `PRODUCT_HAS_VARIANTS`). A simple product sends them, but `stock` only when it
 * changed: it is a SET, and sending the same number would write a pointless ledger entry.
 */
export function toPatchBody(
  v: ProductFormValues,
  product: ProductDetail,
  multiLanguage: boolean,
): ProductPatch {
  const body: Record<string, unknown> = {
    ...shared(v, multiLanguage, product),
    slug: v.slug || product.slug,
  }
  if (product.options.length === 0) {
    const f = variantFields(v)
    const { stock, ...rest } = f
    Object.assign(body, rest)
    if (stock !== product.stock) body.stock = stock
  }
  return body as ProductPatch
}
