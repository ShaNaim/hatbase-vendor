'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button, buttonVariants } from '@/components/ui/button'
import { MEMBER_CART_TOKEN, type StoreApi } from '@/features/cart/api'
import { useCartContext } from '@/features/cart/provider'
import type { Order } from '@/features/cart/types'
import { createOrderTokens } from '@/features/checkout/order-tokens'
import { paymentRedirect } from '@/features/checkout/redirect'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { formatDateTime, formatInteger, localiseDigits } from '@/lib/format'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { CodeEntry } from './code-entry'
import {
  AddressBlock,
  ItemList,
  OrderTotals,
  ShipmentList,
  StatusBadge,
  TimelineList,
} from './order-parts'

/** How long we keep asking after a payment page sends the shopper back. */
export const POLL_MS = 3000
export const POLL_LIMIT_MS = 90_000

const noopSubscribe = () => () => undefined

export function OrderView({ id, returned, pay }: { id: string; returned: boolean; pay: boolean }) {
  const t = useTranslations('Order')
  const locale = useLocale() as Locale
  const ctx = useCartContext()
  const errors = useErrorText()
  const queryClient = useQueryClient()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [startedAt] = useState(() => Date.now())
  const [now, setNow] = useState(startedAt)
  // The access token lives in localStorage: unknown on the server (undefined), read after hydration.
  const token = useSyncExternalStore(
    noopSubscribe,
    () => (ctx ? createOrderTokens(ctx.publishableKey).get(id) : null),
    () => undefined,
  )

  // A guest order opens with its access token, straight from the browser. A signed-in shopper's
  // own order opens with the session cookie, through this site's proxy (no token is kept for it).
  const via = token ? 'guest' : ctx?.signedIn ? 'member' : 'none'
  const orderApi = (via === 'guest' ? ctx?.directApi : ctx?.api) as StoreApi
  const orderToken = token ?? MEMBER_CART_TOKEN
  const key = ['order', ctx?.publishableKey, id, via] as const
  const query = useQuery({
    queryKey: key,
    queryFn: () => orderApi.getOrder(id, orderToken),
    enabled: Boolean(ctx && via !== 'none'),
    retry: (count, error) =>
      !(error instanceof HaatbaseError && error.status > 0 && error.status < 500) && count < 2,
    refetchInterval: (q) => {
      const o = q.state.data
      const waiting =
        returned &&
        o?.paymentMethod === 'online' &&
        (o.paymentStatus === 'pending' || o.paymentStatus === 'unpaid')
      return waiting && Date.now() - startedAt < POLL_LIMIT_MS ? POLL_MS : false
    },
  })
  const order = query.data

  useEffect(() => {
    if (order) headingRef.current?.focus()
  }, [order?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const waiting =
    returned &&
    order?.paymentMethod === 'online' &&
    (order.paymentStatus === 'pending' || order.paymentStatus === 'unpaid')
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(timer)
  }, [waiting])
  const gaveUp = Boolean(waiting) && now - startedAt >= POLL_LIMIT_MS

  const setOrder = (o: Order) => queryClient.setQueryData(key, o)
  const testMode = Boolean(ctx?.publishableKey.startsWith('pk_test_'))

  if (!ctx) return <Plain title={t('noKeyTitle')} body={t('noKeyBody')} />
  if (token === undefined) {
    return (
      <p role="status" aria-busy="true" className="mt-8 text-muted-foreground">
        {t('loading')}
      </p>
    )
  }
  if (via === 'none') return <NoAccess />
  if (query.isError) {
    const e = query.error
    if (e instanceof HaatbaseError && (e.status === 404 || e.status === 401))
      return <NoAccess notFound />
    return (
      <div role="alert" className="kantha-card mt-6">
        <div className="relative">
          <h2 className="text-xl font-bold">{t('loadErrorTitle')}</h2>
          <p className="mt-2">{errors.of(e)}</p>
          <Button type="button" className="mt-4" onClick={() => void query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      </div>
    )
  }
  if (!order) {
    return (
      <p role="status" aria-busy="true" className="mt-8 text-muted-foreground">
        {t('loading')}
      </p>
    )
  }

  const awaiting = order.confirmationStatus === 'awaiting' && order.status === 'pending'
  return (
    <div className="mt-6 grid gap-8">
      <header>
        <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold outline-none sm:text-4xl">
          {t('title', { number: localiseDigits(String(order.number), locale) })}
        </h1>
        <div className="stitch mt-3 w-24" aria-hidden="true" />
        <p className="mt-3 flex flex-wrap items-center gap-2" role="status" aria-live="polite">
          <StatusBadge status={order.status} />
          <span className="text-muted-foreground">{t('payment')}</span>
          <StatusBadge
            status={
              order.paymentStatus === 'unpaid' && order.paymentMethod === 'cod'
                ? 'payOnDelivery'
                : order.paymentStatus
            }
          />
          <span className="text-muted-foreground">{formatDateTime(order.placedAt, locale)}</span>
        </p>
      </header>

      {order.confirmationStatus === 'failed' ? (
        <section role="status" className="rounded-lg border-2 border-accent p-4">
          <h2 className="text-lg font-bold">{t('failedTitle')}</h2>
          <p className="mt-1">
            {t('failedBody', { phone: order.phone ?? order.shippingAddress.phone })}
          </p>
        </section>
      ) : null}

      {awaiting ? (
        <CodeEntry
          order={order}
          orderToken={orderToken}
          api={orderApi}
          testMode={testMode}
          onOrder={setOrder}
          onStale={() => void query.refetch()}
        />
      ) : order.confirmationStatus === 'confirmed' && order.paymentMethod === 'cod' ? (
        <p role="status" className="rounded-lg border-2 border-accent p-4 font-semibold">
          {t('confirmedNote')}
        </p>
      ) : null}

      {order.paymentMethod === 'online' ? (
        <PaymentBox
          order={order}
          api={orderApi}
          token={orderToken}
          returned={returned}
          autoPay={pay}
          waiting={Boolean(waiting)}
          gaveUp={gaveUp}
          now={now}
          onRecheck={() => void query.refetch()}
        />
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="order-items">
          <h2 id="order-items" className="text-xl font-bold">
            {t('items')}
          </h2>
          <ItemList order={order} />
          {order.customerNote ? (
            <p className="mt-3 text-sm">
              <span className="font-semibold">{t('yourNote')}</span> {order.customerNote}
            </p>
          ) : null}
        </section>
        <aside className="grid h-fit gap-6">
          <section aria-labelledby="order-totals" className="kantha-card">
            <div className="relative">
              <h2 id="order-totals" className="mb-3 text-xl font-bold">
                {t('totals')}
              </h2>
              <OrderTotals order={order} />
            </div>
          </section>
          <section aria-labelledby="order-ship">
            <h2 id="order-ship" className="text-xl font-bold">
              {t('deliveryTo')}
            </h2>
            <div className="mt-2">
              <AddressBlock order={order} />
              <p className="mt-2 text-sm text-muted-foreground">
                {order.shippingRate.name}
                {order.shippingRate.estimatedDaysMin !== null &&
                order.shippingRate.estimatedDaysMax !== null
                  ? ` · ${t('eta', {
                      min: formatInteger(order.shippingRate.estimatedDaysMin, locale),
                      max: formatInteger(order.shippingRate.estimatedDaysMax, locale),
                    })}`
                  : ''}
              </p>
            </div>
          </section>
        </aside>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="order-timeline">
          <h2 id="order-timeline" className="mb-3 text-xl font-bold">
            {t('timeline')}
          </h2>
          <TimelineList events={order.timeline} />
        </section>
        <section aria-labelledby="order-shipments">
          <h2 id="order-shipments" className="mb-3 text-xl font-bold">
            {t('shipments')}
          </h2>
          <ShipmentList shipments={order.shipments} />
        </section>
      </div>

      <InvoiceButton order={order} api={orderApi} token={orderToken} />
      <p className="text-sm text-muted-foreground">
        {t('saveNote')}{' '}
        <Link href="/track" className="underline">
          {t('trackLink')}
        </Link>
      </p>
    </div>
  )
}

function Plain({ title, body }: { title: string; body: string }) {
  return (
    <section className="mt-8 max-w-xl" role="status">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{body}</p>
    </section>
  )
}

/** This browser has no access key for the order (another device, expired, cleared storage). */
function NoAccess({ notFound = false }: { notFound?: boolean }) {
  const t = useTranslations('Order')
  return (
    <section className="mt-8 max-w-xl" role="status">
      <h1 className="text-2xl font-bold">{notFound ? t('notFoundTitle') : t('noAccessTitle')}</h1>
      <p className="mt-2 text-muted-foreground">
        {notFound ? t('notFoundBody') : t('noAccessBody')}
      </p>
      <Link href="/track" className={`${buttonVariants({ size: 'lg' })} mt-5 no-underline`}>
        {t('trackLink')}
      </Link>
    </section>
  )
}

function PaymentBox({
  order,
  api,
  token,
  returned,
  autoPay,
  waiting,
  gaveUp,
  now,
  onRecheck,
}: {
  order: Order
  api: StoreApi
  token: string
  returned: boolean
  autoPay: boolean
  waiting: boolean
  gaveUp: boolean
  now: number
  onRecheck: () => void
}) {
  const t = useTranslations('Order')
  const locale = useLocale() as Locale
  const ctx = useCartContext()
  const errors = useErrorText()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = useId()
  const paid = order.paymentStatus === 'paid'
  const open = order.status === 'pending' && !paid && order.paymentStatus !== 'refunded'
  const holdUntil =
    order.reservedUntil && Date.parse(order.reservedUntil) > now ? order.reservedUntil : null

  async function pay() {
    if (!ctx) return
    setPending(true)
    setError(null)
    try {
      const payment = await api.startPayment(
        order.id,
        token,
        `${window.location.origin}/${locale}/order/return`,
      )
      const url = paymentRedirect(payment.redirectUrl)
      if (url) window.location.assign(url)
      else setError(t('payNoUrl'))
    } catch (e) {
      setError(errors.of(e))
    } finally {
      setPending(false)
    }
  }

  if (paid) {
    return (
      <p role="status" className="rounded-lg border-2 border-accent p-4 font-semibold">
        {t('paidNote')}
      </p>
    )
  }
  return (
    <section aria-labelledby={`${id}-h`} className="kantha-card">
      <div className="relative">
        <h2 id={`${id}-h`} className="text-xl font-bold">
          {t('payTitle')}
        </h2>
        <div role="status" aria-live="polite" className="mt-2">
          {waiting && !gaveUp ? (
            <p>{t('payChecking')}</p>
          ) : gaveUp ? (
            <p>{t('payGaveUp')}</p>
          ) : returned && order.paymentStatus === 'failed' ? (
            <p className="font-semibold text-destructive">{t('payFailed')}</p>
          ) : autoPay ? (
            <p>{t('payNotStarted')}</p>
          ) : (
            <p>{t('payBody')}</p>
          )}
        </div>
        {holdUntil && open ? (
          <p className="mt-2 text-sm">
            {t('payHold', { time: formatDateTime(holdUntil, locale) })}
          </p>
        ) : null}
        <div role="alert">
          {error ? <p className="mt-2 font-semibold text-destructive">{error}</p> : null}
        </div>
        {open ? (
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" size="lg" onClick={() => void pay()} disabled={pending}>
              {pending
                ? t('payStarting')
                : order.paymentStatus === 'failed' || returned
                  ? t('payRetry')
                  : t('payNow')}
            </Button>
            {gaveUp || returned ? (
              <Button type="button" variant="outline" size="lg" onClick={onRecheck}>
                {t('payRecheck')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  )
}

function InvoiceButton({ order, api, token }: { order: Order; api: StoreApi; token: string }) {
  const t = useTranslations('Order')
  const ctx = useCartContext()
  const errors = useErrorText()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const label = useMemo(() => `invoice-${order.number}.pdf`, [order.number])

  async function download() {
    if (!ctx) return
    setPending(true)
    setError(null)
    try {
      const blob = await api.invoicePdf(order.id, token)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = label
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (e) {
      setError(errors.of(e))
    } finally {
      setPending(false)
    }
  }
  return (
    <div>
      <Button type="button" variant="outline" onClick={() => void download()} disabled={pending}>
        <Download aria-hidden />
        {pending ? t('invoicePreparing') : t('invoice')}
      </Button>
      <div role="alert">
        {error ? <p className="mt-2 font-semibold text-destructive">{error}</p> : null}
      </div>
    </div>
  )
}
