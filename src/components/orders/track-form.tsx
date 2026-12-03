'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button } from '@/components/ui/button'
import { useCartContext } from '@/features/cart/provider'
import type { TrackedOrder } from '@/features/cart/types'
import { normalisePhone, toAsciiDigits } from '@/features/checkout/phone'
import { HaatbaseError } from '@/lib/haatbase/errors'
import type { Locale } from '@/i18n/routing'
import { formatDateTime, localiseDigits } from '@/lib/format'
import { OrderTotals, ShipmentList, StatusBadge, TimelineList } from './order-parts'

const inputClass =
  'mt-1 block min-h-11 w-full rounded-md border-2 border-border bg-background px-3 py-2 aria-[invalid=true]:border-destructive'

/** Order number and phone. Every mismatch is the same "not found" from the API; so it is here. */
export function TrackForm() {
  const t = useTranslations('Track')
  const locale = useLocale() as Locale
  const ctx = useCartContext()
  const errors = useErrorText()
  const id = useId()
  const numberRef = useRef<HTMLInputElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)
  const [number, setNumber] = useState('')
  const [phone, setPhone] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ number?: string; phone?: string }>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<TrackedOrder | null>(null)

  useEffect(() => {
    if (result) resultRef.current?.focus()
  }, [result])
  useEffect(() => {
    if (problem) alertRef.current?.focus()
  }, [problem])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ctx) return
    const digits = toAsciiDigits(number).replace(/^#/, '').trim()
    const p = normalisePhone(phone)
    const next: typeof fieldErrors = {}
    if (!/^\d{1,9}$/.test(digits)) next.number = t('numberInvalid')
    if (!p.ok) next.phone = t('phoneInvalid')
    setFieldErrors(next)
    setProblem(null)
    if (next.number) return void numberRef.current?.focus()
    if (next.phone || !p.ok) return void phoneRef.current?.focus()
    setPending(true)
    setResult(null)
    try {
      setResult(await ctx.directApi.trackOrder(digits, p.e164))
    } catch (err) {
      setProblem(
        err instanceof HaatbaseError && err.status === 404
          ? t('notFound')
          : err instanceof HaatbaseError && err.status === 429
            ? `${t('rateLimited')} ${errors.of(err)}`
            : errors.of(err),
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[22rem_1fr]">
      <form onSubmit={(e) => void submit(e)} noValidate className="grid h-fit gap-4">
        <div>
          <label htmlFor={`${id}-n`} className="font-semibold">
            {t('number')}
          </label>
          <input
            ref={numberRef}
            id={`${id}-n`}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            placeholder="1001"
            aria-invalid={fieldErrors.number ? true : undefined}
            aria-describedby={fieldErrors.number ? `${id}-ne` : undefined}
            className={inputClass}
          />
          {fieldErrors.number ? (
            <p id={`${id}-ne`} className="mt-1 font-semibold text-destructive">
              {fieldErrors.number}
            </p>
          ) : null}
        </div>
        <div>
          <label htmlFor={`${id}-p`} className="font-semibold">
            {t('phone')}
          </label>
          <input
            ref={phoneRef}
            id={`${id}-p`}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="01XXXXXXXXX"
            aria-invalid={fieldErrors.phone ? true : undefined}
            aria-describedby={fieldErrors.phone ? `${id}-pe` : `${id}-ph`}
            className={inputClass}
          />
          <p id={`${id}-ph`} className="mt-1 text-sm text-muted-foreground">
            {t('phoneHint')}
          </p>
          {fieldErrors.phone ? (
            <p id={`${id}-pe`} className="mt-1 font-semibold text-destructive">
              {fieldErrors.phone}
            </p>
          ) : null}
        </div>
        <div ref={alertRef} tabIndex={-1} role="alert" className="outline-none">
          {problem ? <p className="font-semibold text-destructive">{problem}</p> : null}
        </div>
        <Button type="submit" size="lg" disabled={pending || !ctx}>
          {pending ? t('looking') : t('submit')}
        </Button>
        <p className="text-sm text-muted-foreground">{t('limits')}</p>
      </form>

      <div aria-live="polite">
        {result ? (
          <section aria-labelledby={`${id}-r`} className="grid gap-6">
            <header>
              <h2
                id={`${id}-r`}
                ref={resultRef}
                tabIndex={-1}
                className="text-2xl font-bold outline-none"
              >
                {t('resultTitle', { number: localiseDigits(String(result.number), locale) })}
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={result.status} />
                <StatusBadge
                  status={
                    result.paymentStatus === 'unpaid' && result.paymentMethod === 'cod'
                      ? 'payOnDelivery'
                      : result.paymentStatus
                  }
                />
                <span className="text-muted-foreground">
                  {formatDateTime(result.placedAt, locale)}
                </span>
              </p>
            </header>
            <div className="kantha-card">
              <div className="relative">
                <OrderTotals order={result} />
              </div>
            </div>
            <section aria-labelledby={`${id}-t`}>
              <h3 id={`${id}-t`} className="mb-3 text-xl font-bold">
                {t('timeline')}
              </h3>
              <TimelineList events={result.timeline} />
            </section>
            <section aria-labelledby={`${id}-s`}>
              <h3 id={`${id}-s`} className="mb-3 text-xl font-bold">
                {t('shipments')}
              </h3>
              <ShipmentList shipments={result.shipments} />
            </section>
          </section>
        ) : null}
      </div>
    </div>
  )
}
