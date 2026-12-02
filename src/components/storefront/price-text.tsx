import { useLocale, useTranslations } from 'next-intl'
import { priceView } from '@/features/catalog/price'
import type { Locale } from '@/i18n/routing'
import { cn } from '@/lib/utils'

type Props = {
  minPrice: number
  maxPrice: number
  compareAtPrice: number | null
  className?: string
}

/** Price, "from" for a range, and a struck-through old price. Money is only formatted here. */
export function PriceText({ minPrice, maxPrice, compareAtPrice, className }: Props) {
  const t = useTranslations('Catalog')
  const locale = useLocale() as Locale
  const view = priceView({ minPrice, maxPrice, compareAtPrice }, locale)
  return (
    <p className={cn('flex flex-wrap items-baseline gap-x-2', className)}>
      <span className="font-bold">{view.from ? t('from', { price: view.text }) : view.text}</span>
      {view.compareAt ? (
        <s className="text-sm text-muted-foreground">
          <span className="sr-only">{t('was', { price: view.compareAt })}</span>
          <span aria-hidden="true">{view.compareAt}</span>
        </s>
      ) : null}
    </p>
  )
}
