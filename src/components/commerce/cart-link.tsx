'use client'

import { ShoppingBag } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useCart } from '@/features/cart/provider'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { formatInteger } from '@/lib/format'

/** The header's cart link with the item count. Reads the cart only if this browser has one. */
export function CartLink() {
  const t = useTranslations('Nav')
  const locale = useLocale() as Locale
  const { cart } = useCart()
  const count = cart?.itemCount ?? 0
  return (
    <Link
      href="/cart"
      className="relative inline-flex size-11 items-center justify-center rounded-md hover:bg-surface"
    >
      <ShoppingBag className="size-5" aria-hidden />
      <span className="sr-only">{count > 0 ? t('cartCount', { count }) : t('cart')}</span>
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -end-0.5 -top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground"
        >
          {formatInteger(count, locale)}
        </span>
      ) : null}
    </Link>
  )
}
