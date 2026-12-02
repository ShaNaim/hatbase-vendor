'use client'

import { useLocale, useTranslations } from 'next-intl'
import type { UseFormRegisterReturn } from 'react-hook-form'
import type { ShippingRate } from '@/features/cart/types'
import type { Locale } from '@/i18n/routing'
import { formatBdt, formatInteger } from '@/lib/format'

type Props = {
  rates: ShippingRate[]
  chosen: string
  register: UseFormRegisterReturn
  error?: string | undefined
  errorId: string
}

/** The delivery options for the district, as radio buttons. Prices are the API's. */
export function ShippingOptions({ rates, chosen, register, error, errorId }: Props) {
  const t = useTranslations('Checkout')
  const locale = useLocale() as Locale
  return (
    <div className="grid gap-2" role="radiogroup" aria-describedby={error ? errorId : undefined}>
      {rates.map((rate) => {
        const days =
          rate.estimatedDaysMin === null && rate.estimatedDaysMax === null
            ? null
            : rate.estimatedDaysMin === rate.estimatedDaysMax ||
                rate.estimatedDaysMin === null ||
                rate.estimatedDaysMax === null
              ? t('etaOne', {
                  days: formatInteger(
                    (rate.estimatedDaysMax ?? rate.estimatedDaysMin) as number,
                    locale,
                  ),
                })
              : t('etaRange', {
                  min: formatInteger(rate.estimatedDaysMin, locale),
                  max: formatInteger(rate.estimatedDaysMax, locale),
                })
        const why = rate.free
          ? rate.freeReason === 'coupon'
            ? t('freeCoupon')
            : rate.freeReason === 'threshold' && rate.freeOverSubtotal !== null
              ? t('freeThreshold', { amount: formatBdt(rate.freeOverSubtotal, locale) })
              : null
          : rate.freeOverSubtotal
            ? t('freeOver', { amount: formatBdt(rate.freeOverSubtotal, locale) })
            : null
        return (
          <label
            key={rate.id}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border-2 border-border bg-background p-3 has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-accent"
          >
            <input
              type="radio"
              value={rate.id}
              checked={chosen === rate.id}
              {...register}
              className="mt-1 size-5 accent-[var(--color-accent)]"
            />
            <span className="grid flex-1 gap-0.5">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold">{rate.name}</span>
                <span className="font-bold">
                  {rate.free ? t('free') : formatBdt(rate.amount, locale)}
                </span>
              </span>
              {days ? <span className="text-sm text-muted-foreground">{days}</span> : null}
              {why ? <span className="text-sm text-muted-foreground">{why}</span> : null}
              {rate.free && rate.baseAmount > 0 ? (
                <span className="text-sm text-muted-foreground">
                  <s>{formatBdt(rate.baseAmount, locale)}</s>
                </span>
              ) : null}
              {!rate.codAllowed ? (
                <span className="text-sm font-semibold text-muted-foreground">
                  {t('onlineOnly')}
                </span>
              ) : null}
            </span>
          </label>
        )
      })}
    </div>
  )
}
