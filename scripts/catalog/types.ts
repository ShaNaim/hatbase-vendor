import type { ProductImageSpec } from '../make-images'

export type Bilingual = { en: string; bn: string }

export type CategorySeed = {
  slug: string
  name: Bilingual
  description: Bilingual
  /** Slug of the parent category; parents must come first in the list. */
  parent?: string
  sort: number
}

export type CollectionSeed = {
  slug: string
  title: string
  description: string
  /** Bengali text, sent as `translations.bn`. */
  bn: { title: string; description: string }
  sort: number
  /** Product slugs, in display order. */
  products: string[]
}

export type VariantPlan = {
  price: number
  compareAtPrice?: number
  stock: number
  weightGrams?: number
}

export type ProductSeed = {
  slug: string
  title: Bilingual
  /** One or two plain sentences; wrapped in <p> when sent. */
  description: Bilingual
  categories: string[]
  tags: string[]
  /** Paisa. For a product with options this is the price of the first variant. */
  price: number
  compareAtPrice?: number
  weightGrams: number
  stock: number
  lowStockThreshold?: number
  sku: string
  options?: { name: string; values: string[] }[]
  /** Price, stock and weight for one combination of option values (in option order). */
  variant?: (values: string[]) => VariantPlan
  images: ProductImageSpec[]
  seo: { title: string; description: string }
}
