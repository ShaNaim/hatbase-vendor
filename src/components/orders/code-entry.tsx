'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button } from '@/components/ui/button'
import type { StoreApi } from '@/features/cart/api'
import type { Order } from '@/features/cart/types'
import { normaliseCode } from '@/features/checkout/phone'
import { HaatbaseError } from '@/lib/haatbase/errors'
import type { Locale } from '@/i18n/routing'
import { formatInteger } from '@/lib/format'

type Props = {
  order: Order
  orderToken: string
  api: Pick<StoreApi, 'confirmOrder' | 'resendCode'>
  testMode: boolean
  onOrder: (order: Order) => void
  /** Ask the page to read the order again (a wrong-code limit changes its state). */
  onStale: () => void
}

/** Seconds until a new code may be asked for, from how long ago the order was placed. */
export function initialWait(placedAt: string, now = Date.now()): number {
  const since = Math.floor((now - Date.parse(placedAt)) / 1000)
  return Number.isFinite(since) && since >= 0 && since < 60 ? 60 - since : 0
}

/** Retry-after of a 429 from the resend endpoint: the body's `retryAfterSeconds`, else the header. */
export function waitFrom(error: unknown): number | null {
  if (!(error instanceof HaatbaseError) || error.status !== 429) return null
  const d = error.details
  const body =
    typeof d === 'object' && d !== null && 'retryAfterSeconds' in d
      ? Number((d as { retryAfterSeconds: unknown }).retryAfterSeconds)
      : NaN
  const n = Number.isFinite(body) ? body : error.retryAfter
  return typeof n === 'number' && n > 0 ? Math.ceil(n) : 60
}

export function CodeEntry({ order, orderToken, api, testMode, onOrder, onStale }: Props) {
  const t = useTranslations('Order')
  const locale = useLocale() as Locale
  const errors = useErrorText()
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [wait, setWait] = useState(() => initialWait(order.placedAt))
  const [sent, setSent] = useState(false)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = normaliseCode(code)
    if (!clean) {
      setError(t('codeFormat'))
      field.current?.focus()
      return
    }
    setPending(true)
    setError(null)
    try {
      onOrder(await api.confirmOrder(order.id, orderToken, clean))
    } catch (err) {
      setError(errors.of(err))
      if (
        err instanceof HaatbaseError &&
        ['OTP_ATTEMPTS_EXCEEDED', 'ORDER_NOT_AWAITING_CONFIRMATION', 'ORDER_NOT_PENDING'].includes(
          err.code,
        )
      ) {
        onStale()
      } else {
        field.current?.focus()
      }
    } finally {
      setPending(false)
    }
  }

  async function resend() {
    setResending(true)
    setError(null)
    setSent(false)
    try {
      await api.resendCode(order.id, orderToken)
      setSent(true)
      setWait(60)
    } catch (err) {
      const w = waitFrom(err)
      if (w) setWait(w)
      setError(errors.of(err))
      if (err instanceof HaatbaseError && err.code === 'ORDER_NOT_AWAITING_CONFIRMATION') onStale()
    } finally {
      setResending(false)
    }
  }

  return (
    <section aria-labelledby={`${id}-h`} className="kantha-card">
      <div className="relative">
        <h2 id={`${id}-h`} className="text-xl font-bold">
          {t('codeTitle')}
        </h2>
        <p className="mt-2">
          {t('codeBody', { phone: order.phone ?? order.shippingAddress.phone })}
        </p>
        {testMode ? (
          <p className="mt-2 rounded-md bg-background p-3 text-sm">{t('codeTestMode')}</p>
        ) : null}
        <form onSubmit={(e) => void submit(e)} className="mt-4" noValidate>
          <label htmlFor={`${id}-c`} className="block font-semibold">
            {t('codeLabel')}
          </label>
          <input
            ref={field}
            id={`${id}-c`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9০-৯ ]*"
            maxLength={14}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-e` : `${id}-hint`}
            className="mt-1 block min-h-12 w-full max-w-xs rounded-md border-2 border-border bg-background px-3 text-center text-2xl tracking-[0.3em] aria-[invalid=true]:border-destructive"
          />
          <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
            {t('codeHint')}
          </p>
          <div role="alert">
            {error ? (
              <p id={`${id}-e`} className="mt-1 font-semibold text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? t('codeChecking') : t('codeConfirm')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => void resend()}
              disabled={wait > 0 || resending}
            >
              {wait > 0 ? t('resendWait', { seconds: formatInteger(wait, locale) }) : t('resend')}
            </Button>
          </div>
          <p role="status" aria-live="polite" className="mt-2 text-sm text-muted-foreground">
            {sent ? t('resent') : wait === 0 ? t('resendReady') : ''}
          </p>
        </form>
      </div>
    </section>
  )
}
