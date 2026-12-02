import { formatBdt } from '@/lib/format'
import type { Locale } from '@/i18n/routing'

export type PriceView = {
  /** The (lowest) price. */
  text: string
  /** True when the product's variants cost different amounts: show "from". */
  from: boolean
  /** The struck-through old price; only for a single price that is really lower. */
  compareAt: string | null
}

/** Prices are integer paisa from the API; this only chooses what to show. */
export function priceView(
  input: { minPrice: number; maxPrice: number; compareAtPrice: number | null },
  locale: Locale,
): PriceView {
  const from = input.maxPrice > input.minPrice
  const hasCompare = !from && input.compareAtPrice !== null && input.compareAtPrice > input.minPrice
  return {
    text: formatBdt(input.minPrice, locale),
    from,
    compareAt: hasCompare ? formatBdt(input.compareAtPrice as number, locale) : null,
  }
}

export function variantPriceView(
  variant: { price: number; compareAtPrice: number | null },
  locale: Locale,
): PriceView {
  return priceView(
    { minPrice: variant.price, maxPrice: variant.price, compareAtPrice: variant.compareAtPrice },
    locale,
  )
}
