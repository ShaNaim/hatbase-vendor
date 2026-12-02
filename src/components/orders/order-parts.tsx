'use client'

import { useLocale, useTranslations } from 'next-intl'
import { Totals } from '@/components/commerce/totals'
import type { Order, TrackedOrder } from '@/features/cart/types'
import { DIVISIONS } from '@/features/checkout/districts'
import type { Locale } from '@/i18n/routing'
import { formatBdt, formatDateTime, formatInteger } from '@/lib/format'
import { safeExternalUrl } from '@/lib/safe-url'

type Timeline = (Order | TrackedOrder)['timeline']
type Shipments = (Order | TrackedOrder)['shipments']

export function statusLabel(t: ReturnType<typeof useTranslations>, status: string): string {
  const get = t as unknown as (k: string) => string
  const key = `status.${status}`
  return t.has(key as never) ? get(key) : status
}

export function StatusBadge({ status }: { status: string }) {
  const t = useTranslations('Order')
  const tone =
    status === 'cancelled' || status === 'expired' || status === 'failed' || status === 'returned'
      ? 'bg-destructive text-background'
      : status === 'delivered' || status === 'confirmed' || status === 'paid'
        ? 'bg-accent text-accent-foreground'
        : 'bg-surface text-foreground border border-border'
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-full px-3 text-sm font-semibold ${tone}`}
    >
      {statusLabel(t, status)}
    </span>
  )
}

export function OrderTotals({ order }: { order: Order | TrackedOrder }) {
  return (
    <Totals
      data={{
        subtotal: order.subtotal,
        discountTotal: order.discountTotal,
        shippingTotal: order.shippingTotal,
        taxTotal: order.taxTotal,
        grandTotal: order.grandTotal,
        taxInclusive: 'taxInclusive' in order ? order.taxInclusive : false,
        couponCode: 'couponCode' in order ? order.couponCode : null,
      }}
    />
  )
}

export function TimelineList({ events }: { events: Timeline }) {
  const t = useTranslations('Order')
  const locale = useLocale() as Locale
  if (events.length === 0) return <p className="text-muted-foreground">{t('noTimeline')}</p>
  return (
    <ol className="grid gap-3 border-s-2 border-dashed border-accent/60 ps-4">
      {[...events]
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map((e, i) => (
          <li key={`${e.createdAt}-${i}`}>
            <p className="font-semibold">
              {e.status ? statusLabel(t, e.status) : (e.message ?? e.type)}
            </p>
            {e.status && e.message ? (
              <p className="text-sm text-muted-foreground" lang="en">
                {e.message}
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground">
              <time dateTime={e.createdAt}>{formatDateTime(e.createdAt, locale)}</time>
            </p>
          </li>
        ))}
    </ol>
  )
}

export function ShipmentList({ shipments }: { shipments: Shipments }) {
  const t = useTranslations('Order')
  if (shipments.length === 0) return <p className="text-muted-foreground">{t('noShipments')}</p>
  return (
    <ul className="grid gap-3">
      {shipments.map((s, i) => {
        const link = safeExternalUrl(s.trackingUrl)
        return (
          <li
            key={`${s.courier}-${s.trackingNumber ?? i}`}
            className="rounded-md border border-border p-3"
          >
            <p className="font-semibold">
              {s.courier} <StatusBadge status={`shipment_${s.status}`} />
            </p>
            {s.trackingNumber ? (
              <p className="text-sm">{t('trackingNumber', { number: s.trackingNumber })}</p>
            ) : null}
            {link ? (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex min-h-11 items-center underline"
              >
                {t('trackShipment')}
                <span className="sr-only"> {t('opensNewTab')}</span>
              </a>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export function AddressBlock({ order }: { order: Order }) {
  const locale = useLocale() as Locale
  const a = order.shippingAddress
  const district = DIVISIONS.flatMap((d) => d.districts).find((d) => d.name === a.district)
  return (
    <address className="not-italic leading-relaxed">
      <span className="font-semibold">{a.name}</span>
      <br />
      {a.line1}
      {a.line2 ? (
        <>
          <br />
          {a.line2}
        </>
      ) : null}
      <br />
      {[a.area, locale === 'bn' && district ? district.bn : a.district, a.postalCode]
        .filter(Boolean)
        .join(', ')}
      <br />
      <span dir="ltr">{a.phone}</span>
    </address>
  )
}

export function ItemList({ order }: { order: Order }) {
  const t = useTranslations('Order')
  const locale = useLocale() as Locale
  return (
    <ul className="divide-y divide-border">
      {order.items.map((item) => (
        <li key={item.id} className="flex items-start justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="font-semibold leading-snug" lang={locale === 'en' ? undefined : 'en'}>
              {item.title}
            </p>
            {item.variantTitle ? (
              <p className="text-sm text-muted-foreground">{item.variantTitle}</p>
            ) : null}
            <p className="text-sm text-muted-foreground">
              {t('qtyPrice', {
                quantity: formatInteger(item.quantity, locale),
                price: formatBdt(item.unitPrice, locale),
              })}
            </p>
          </div>
          <p className="font-semibold">{formatBdt(item.total, locale)}</p>
        </li>
      ))}
    </ul>
  )
}
