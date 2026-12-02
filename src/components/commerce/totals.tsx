'use client'

import { useLocale, useTranslations } from 'next-intl'
import { formatBdt } from '@/lib/format'
import type { Locale } from '@/i18n/routing'

export type TotalsData = {
  subtotal: number
  discountTotal: number
  /** `null` until a delivery option is chosen. */
  shippingTotal: number | null
  taxTotal: number
  grandTotal: number
  taxInclusive: boolean
  freeShipping?: boolean
  couponCode?: string | null
  /** Show "Total" as a plain row (the checkout adds the delivery to it). */
  shippingNote?: 'atCheckout'
}

/**
 * The money lines of a cart or an order, exactly as the API sent them. Nothing is
 * added up here; the one sum the checkout page shows is its own and says so.
 */
export function Totals({ data, headingId }: { data: TotalsData; headingId?: string }) {
  const t = useTranslations('Totals')
  const locale = useLocale() as Locale
  const money = (n: number) => formatBdt(n, locale)
  const row = 'flex items-baseline justify-between gap-4'
  return (
    <dl aria-labelledby={headingId} className="grid gap-2">
      <div className={row}>
        <dt>{t('subtotal')}</dt>
        <dd>{money(data.subtotal)}</dd>
      </div>
      {data.discountTotal > 0 ? (
        <div className={row}>
          <dt>{data.couponCode ? t('discountCode', { code: data.couponCode }) : t('discount')}</dt>
          <dd>
            <span aria-hidden="true">−</span>
            <span className="sr-only">{t('minus')}</span>
            {money(data.discountTotal)}
          </dd>
        </div>
      ) : null}
      <div className={row}>
        <dt>{t('shipping')}</dt>
        <dd>
          {data.shippingTotal === null
            ? data.freeShipping
              ? t('free')
              : t('atCheckout')
            : data.shippingTotal === 0
              ? t('free')
              : money(data.shippingTotal)}
        </dd>
      </div>
      {data.taxTotal > 0 ? (
        <div className={row}>
          <dt>{data.taxInclusive ? t('taxIncluded') : t('tax')}</dt>
          <dd>{money(data.taxTotal)}</dd>
        </div>
      ) : null}
      <div className={`${row} border-t border-border pt-2 text-lg font-bold`}>
        <dt>{t('total')}</dt>
        <dd>{money(data.grandTotal)}</dd>
      </div>
    </dl>
  )
}
