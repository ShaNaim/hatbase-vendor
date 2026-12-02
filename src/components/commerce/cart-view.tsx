'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { AlertTriangle, Minus, Plus, Trash2 } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { StoreImage } from '@/components/storefront/store-image'
import { Button, buttonVariants } from '@/components/ui/button'
import { localise } from '@/features/catalog/localise'
import { takeCheckoutFlash, type CheckoutFlash } from '@/features/cart/flash'
import { useCart, useCartActions, useCartBusy, type CartActions } from '@/features/cart/provider'
import type { Cart, CartLine } from '@/features/cart/types'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { formatBdt, formatInteger } from '@/lib/format'
import { Totals } from './totals'
import { useErrorText } from './use-error-text'

const MAX = 99

type Warn = {
  code: string
  available?: number | undefined
  from?: number | undefined
  to?: number | undefined
}

/** The words for a line warning (OUT_OF_STOCK, PRICE_CHANGED, PRODUCT_UNAVAILABLE). */
function warningText(t: ReturnType<typeof useTranslations>, w: Warn, locale: Locale): string {
  const key =
    w.code === 'OUT_OF_STOCK'
      ? (w.available ?? 0) > 0
        ? 'warning.OUT_OF_STOCK_SOME'
        : 'warning.OUT_OF_STOCK_NONE'
      : `warning.${w.code}`
  return (t as unknown as (k: string, v: Record<string, string | number>) => string)(key, {
    available: formatInteger(w.available ?? 0, locale),
    from: formatBdt(w.from ?? 0, locale),
    to: formatBdt(w.to ?? 0, locale),
  })
}

export function CartView() {
  const t = useTranslations('Cart')
  const { cart, status, error, refetch, hasToken } = useCart()
  const actions = useCartActions()
  const errors = useErrorText()
  const busy = useCartBusy()
  const [flash, setFlash] = useState<CheckoutFlash | null>(null)
  const locale = useLocale() as Locale

  // Read once after hydration: it lives in sessionStorage, which the server cannot see.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setFlash(takeCheckoutFlash()), [])
  // A live region whose text follows the cart: a screen reader hears each change.
  const announce = cart
    ? t('updated', {
        count: formatInteger(cart.itemCount, locale),
        total: formatBdt(cart.totals.grandTotal, locale),
      })
    : ''

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <div role="status" aria-live="polite" className="sr-only">
        {announce}
      </div>

      {flash ? <FlashNotice flash={flash} cart={cart} /> : null}

      {!hasToken || (status === 'ready' && (!cart || cart.items.length === 0)) ? (
        <EmptyCart />
      ) : status === 'error' ? (
        <div role="alert" className="kantha-card mt-6">
          <div className="relative">
            <h2 className="text-xl font-bold">{t('loadErrorTitle')}</h2>
            <p className="mt-2">{errors.of(error)}</p>
            <Button type="button" className="mt-4" onClick={refetch}>
              {t('retry')}
            </Button>
          </div>
        </div>
      ) : status === 'loading' || !cart || !actions ? (
        <p role="status" aria-busy="true" className="mt-8 text-muted-foreground">
          {t('loading')}
        </p>
      ) : (
        <CartContents cart={cart} actions={actions} busy={busy} />
      )}
    </div>
  )
}

function EmptyCart() {
  const t = useTranslations('Cart')
  return (
    <div className="mt-8 max-w-xl">
      <h2 className="text-2xl font-bold">{t('emptyTitle')}</h2>
      <p className="mt-2 text-muted-foreground">{t('emptyBody')}</p>
      <Link href="/shop" className={`${buttonVariants({ size: 'lg' })} mt-5 no-underline`}>
        {t('keepShopping')}
      </Link>
    </div>
  )
}

function FlashNotice({ flash, cart }: { flash: CheckoutFlash; cart: Cart | null }) {
  const t = useTranslations('Cart')
  const errors = useErrorText()
  const locale = useLocale() as Locale
  return (
    <div role="alert" className="mt-6 rounded-lg border-2 border-destructive bg-background p-4">
      <p className="font-semibold">{errors.text({ key: flash.key, kind: 'stock' })}</p>
      {flash.lines.length > 0 ? (
        <ul className="mt-2 list-disc ps-5">
          {flash.lines.map((l) => {
            const line = cart?.items.find((i) => i.id === l.lineId)
            const title = line
              ? localise(line.translations, locale, 'title', line.title)?.text
              : null
            return (
              <li key={l.lineId + l.code}>
                {title ? <strong>{title}: </strong> : null}
                {warningText(t, l, locale)}
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

function CartContents({
  cart,
  actions,
  busy,
}: {
  cart: Cart
  actions: CartActions
  busy: boolean
}) {
  const t = useTranslations('Cart')
  const headingId = useId()
  const hasProblem = !cart.ok
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby={`${headingId}-items`}>
        <h2 id={`${headingId}-items`} className="sr-only">
          {t('items')}
        </h2>
        <ul className="divide-y divide-border border-y border-border">
          {cart.items.map((line) => (
            <LineRow key={line.id} line={line} actions={actions} />
          ))}
        </ul>
        <CouponBox cart={cart} actions={actions} />
      </section>

      <aside aria-labelledby={`${headingId}-sum`} className="kantha-card h-fit lg:sticky lg:top-4">
        <div className="relative">
          <h2 id={`${headingId}-sum`} className="text-xl font-bold">
            {t('summary')}
          </h2>
          <div className="mt-4">
            <Totals
              data={{
                ...cart.totals,
                couponCode: cart.coupon?.valid ? cart.coupon.code : null,
              }}
            />
          </div>
          {hasProblem ? (
            <p className="mt-4 flex gap-2 text-sm font-semibold text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t('fixFirst')}
            </p>
          ) : null}
          {cart.ok && !busy ? (
            <Link
              href="/checkout"
              className={`${buttonVariants({ size: 'lg' })} mt-5 w-full no-underline`}
            >
              {t('checkout')}
            </Link>
          ) : (
            <Button type="button" size="lg" disabled className="mt-5 w-full">
              {busy ? t('updating') : t('checkout')}
            </Button>
          )}
          <Link
            href="/shop"
            className={`${buttonVariants({ variant: 'ghost' })} mt-2 w-full no-underline`}
          >
            {t('keepShopping')}
          </Link>
        </div>
      </aside>
    </div>
  )
}

function LineRow({ line, actions }: { line: CartLine; actions: CartActions }) {
  const t = useTranslations('Cart')
  const locale = useLocale() as Locale
  const errors = useErrorText()
  const title = localise(line.translations, locale, 'title', line.title) ?? {
    text: t('unnamed'),
    lang: undefined,
  }
  const [wanted, setWanted] = useState<number | null>(null)
  const latest = useRef<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const shown = wanted ?? line.quantity
  const id = useId()

  async function change(next: number) {
    const q = Math.min(MAX, Math.max(1, next))
    if (q === shown) return
    latest.current = q
    setWanted(q)
    setProblem(null)
    try {
      await actions.setQuantity(line.id, q)
    } catch (error) {
      setProblem(errors.of(error))
      latest.current = null
      setWanted(null)
      return
    }
    // Only let go of the typed value when no newer click is waiting.
    if (latest.current === q) {
      latest.current = null
      setWanted(null)
    }
  }

  /** Updating a line acknowledges its current price (API: PATCH items/{id}). */
  async function acceptPrice() {
    setProblem(null)
    try {
      await actions.setQuantity(line.id, line.quantity)
    } catch (error) {
      setProblem(errors.of(error))
    }
  }

  async function remove() {
    setRemoving(true)
    setProblem(null)
    try {
      await actions.remove(line.id)
    } catch (error) {
      setProblem(errors.of(error))
      setRemoving(false)
    }
  }

  const unavailable = !line.available || line.warnings.some((w) => w.code === 'PRODUCT_UNAVAILABLE')
  const stepper =
    'inline-flex size-11 items-center justify-center rounded-md border-2 border-border bg-background hover:border-accent disabled:opacity-50'

  return (
    <li className="grid grid-cols-[5rem_1fr] gap-x-4 gap-y-2 py-5 sm:grid-cols-[7rem_1fr]">
      <div className="aspect-square overflow-hidden rounded-md bg-surface">
        {line.image ? (
          <StoreImage image={line.image} alt="" sizes="112px" className="size-full object-cover" />
        ) : null}
      </div>
      <div className="min-w-0">
        <p className="font-semibold leading-snug" lang={title.lang}>
          {title.text}
        </p>
        {line.variantTitle ? <p className="text-muted-foreground">{line.variantTitle}</p> : null}
        {!unavailable ? (
          <p className="mt-1">
            {formatBdt(line.unitPrice, locale)}{' '}
            <span className="text-sm text-muted-foreground">{t('each')}</span>
          </p>
        ) : null}
      </div>

      {line.warnings.length > 0 ? (
        <ul className="col-span-2 grid gap-2">
          {line.warnings.map((w) => (
            <li
              key={w.code}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border-2 border-destructive px-3 py-2 text-sm font-semibold"
            >
              <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden />
              <span>{warningText(t, w, locale)}</span>
              {w.code === 'PRICE_CHANGED' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  onClick={() => void acceptPrice()}
                >
                  {t('acceptPrice')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="col-span-2 flex flex-wrap items-center justify-between gap-3">
        {!unavailable ? (
          <div className="flex items-center gap-1" role="group" aria-labelledby={`${id}-qty`}>
            <span id={`${id}-qty`} className="sr-only">
              {t('quantityOf', { title: title.text })}
            </span>
            <button
              type="button"
              className={stepper}
              aria-label={t('decrease')}
              disabled={shown <= 1 || removing}
              onClick={() => void change(shown - 1)}
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <output
              aria-live="polite"
              className="inline-flex min-w-10 justify-center font-semibold"
            >
              {formatInteger(shown, locale)}
            </output>
            <button
              type="button"
              className={stepper}
              aria-label={t('increase')}
              disabled={shown >= MAX || removing}
              onClick={() => void change(shown + 1)}
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-3">
          {!unavailable ? (
            <p className="font-bold">
              <span className="sr-only">{t('lineTotal')} </span>
              {formatBdt(line.total, locale)}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void remove()}
            disabled={removing}
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-3 font-semibold text-destructive hover:bg-surface"
          >
            <Trash2 className="size-4" aria-hidden />
            {t('remove')}
            <span className="sr-only"> {title.text}</span>
          </button>
        </div>
      </div>
      <div role="alert" className="col-span-2">
        {problem ? <p className="font-semibold text-destructive">{problem}</p> : null}
      </div>
    </li>
  )
}

function CouponBox({ cart, actions }: { cart: Cart; actions: CartActions }) {
  const t = useTranslations('Cart')
  const errors = useErrorText()
  const id = useId()
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const coupon = cart.coupon?.code ? cart.coupon : null

  async function apply(e: FormEvent) {
    e.preventDefault()
    const value = code.trim()
    if (!value) {
      setError(t('couponEmpty'))
      input.current?.focus()
      return
    }
    setPending(true)
    setError(null)
    try {
      await actions.applyCoupon(value)
      setCode('')
    } catch (err) {
      setError(errors.of(err))
      input.current?.focus()
    } finally {
      setPending(false)
    }
  }

  async function remove() {
    setPending(true)
    setError(null)
    try {
      await actions.removeCoupon()
    } catch (err) {
      setError(errors.of(err))
    } finally {
      setPending(false)
    }
  }

  const problem = coupon && !coupon.valid ? coupon.problem : null
  return (
    <section aria-labelledby={`${id}-h`} className="mt-6">
      <h2 id={`${id}-h`} className="text-lg font-bold">
        {t('coupon')}
      </h2>
      {coupon ? (
        <div className="mt-2">
          <div className="flex flex-wrap items-center gap-3">
            <p>
              <span className="font-semibold">{coupon.code}</span>{' '}
              <span className={coupon.valid ? 'text-accent' : 'text-destructive'}>
                {coupon.valid ? t('couponApplied') : t('couponInvalid')}
              </span>
            </p>
            <Button type="button" variant="ghost" onClick={() => void remove()} disabled={pending}>
              {t('couponRemove')}
              <span className="sr-only"> {coupon.code}</span>
            </Button>
          </div>
          {problem ? (
            <p role="alert" className="mt-1 font-semibold text-destructive">
              {t('couponStopped')}{' '}
              {errors.of(
                new HaatbaseError({
                  status: 422,
                  code: problem.code,
                  message: problem.message,
                  details: problem.details,
                }),
              )}
            </p>
          ) : null}
        </div>
      ) : (
        <form onSubmit={(e) => void apply(e)} className="mt-2" noValidate>
          <label htmlFor={`${id}-c`} className="block">
            {t('couponLabel')}
          </label>
          <div className="mt-1 flex gap-2">
            <input
              ref={input}
              id={`${id}-c`}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-e` : undefined}
              className="h-11 min-w-0 flex-1 rounded-md border-2 border-border bg-background px-3 uppercase"
            />
            <Button type="submit" variant="outline" disabled={pending}>
              {pending ? t('couponApplying') : t('couponApply')}
            </Button>
          </div>
          {error ? (
            <p id={`${id}-e`} role="alert" className="mt-1 font-semibold text-destructive">
              {error}
            </p>
          ) : null}
        </form>
      )}
      {coupon && error ? (
        <p role="alert" className="mt-1 font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  )
}
