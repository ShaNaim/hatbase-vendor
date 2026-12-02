'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button, buttonVariants } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import {
  createAccessRequestSchema,
  LIMITS,
  type AccessRequestField,
  type AccessRequestInput,
  type AccessRequestPayload,
  type ValidationMessages,
} from '@/lib/access-request/schema'
import { submitAccessRequest, type SubmitResult } from '@/lib/access-request/submit'
import { formatBdt, formatInteger } from '@/lib/format'
import { defaultPlanSlug, loadPlans, type PlanChoice } from './plans'

type Problem =
  Exclude<SubmitResult, { status: 'received' | 'invalid' }> | { status: 'general'; text: string }

const inputClass =
  'mt-1 block min-h-11 w-full rounded-md border-2 border-border bg-background px-3 py-2 text-foreground aria-[invalid=true]:border-destructive'

export function GetStartedForm() {
  const t = useTranslations('GetStarted')
  const locale = useLocale() as Locale

  const messages: ValidationMessages = useMemo(
    () => ({
      required: t('errors.required'),
      tooShort: (min) => t('errors.tooShort', { min: formatInteger(min, locale) }),
      tooLong: (max) => t('errors.tooLong', { max: formatInteger(max, locale) }),
      email: t('errors.email'),
      phone: t('errors.phone'),
      url: t('errors.url'),
      count: t('errors.count'),
      countRange: (min, max) =>
        t('errors.countRange', {
          min: formatInteger(min, locale),
          max: formatInteger(max, locale),
        }),
    }),
    [t, locale],
  )
  const schema = useMemo(() => createAccessRequestSchema(messages), [messages])

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AccessRequestInput, unknown, AccessRequestPayload>({
    resolver: zodResolver(schema),
    defaultValues: {
      businessName: '',
      contactName: '',
      email: '',
      phone: '',
      whatsapp: '',
      website: '',
      intendedUse: '',
      expectedProductCount: '',
      planSlug: '',
    },
  })

  const [plans, setPlans] = useState<PlanChoice[] | null | undefined>(undefined)
  const [plan, setPlan] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const [done, setDone] = useState(false)
  const problemRef = useRef<HTMLDivElement>(null)
  const successRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let live = true
    void loadPlans().then((loaded) => {
      if (!live) return
      setPlans(loaded)
      if (loaded) {
        const slug = defaultPlanSlug(loaded)
        setPlan(slug)
        setValue('planSlug', slug)
      }
    })
    return () => {
      live = false
    }
  }, [setValue])

  useEffect(() => {
    if (done) successRef.current?.focus()
  }, [done])
  useEffect(() => {
    if (problem) problemRef.current?.focus()
  }, [problem])

  async function onValid(payload: AccessRequestPayload) {
    setProblem(null)
    const result = await submitAccessRequest(payload)
    if (result.status === 'received') {
      setDone(true)
      return
    }
    if (result.status === 'invalid') {
      const fields = Object.entries(result.fields) as [AccessRequestField, string][]
      fields.forEach(([field, message], i) =>
        setError(
          field,
          { type: 'server', message: t('errors.serverField', { message }) },
          { shouldFocus: i === 0 },
        ),
      )
      if (fields.length === 0 || result.general)
        setProblem({ status: 'general', text: result.general ?? '' })
      return
    }
    setProblem(result)
  }

  if (done) {
    return (
      <div className="kantha-card mt-10" role="status">
        <div className="relative">
          <h2 ref={successRef} tabIndex={-1} className="text-2xl font-bold outline-none">
            {t('success.title')}
          </h2>
          <p className="mt-3 text-lg">{t('success.body')}</p>
          <p className="mt-3 text-muted-foreground">{t('success.next')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className={`${buttonVariants()} no-underline`}>
              {t('success.home')}
            </Link>
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setDone(false)
                setProblem(null)
              }}
            >
              {t('success.another')}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const hasErrors = Object.keys(errors).length > 0

  function field(
    name: AccessRequestField,
    label: string,
    opts: {
      hint?: string
      required?: boolean
      type?: string
      inputMode?: 'tel' | 'numeric' | 'email' | 'url'
      autoComplete?: string
      textarea?: boolean
    },
  ) {
    const id = `gs-${name}`
    const error = errors[name]?.message as string | undefined
    const describedBy =
      [opts.hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') ||
      undefined
    const common = {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': describedBy,
      className: inputClass,
      ...register(name),
    }
    return (
      <div>
        <label htmlFor={id} className="font-semibold">
          {label}{' '}
          <span className="text-sm font-normal text-muted-foreground">
            ({opts.required ? t('required') : t('optional')})
          </span>
        </label>
        {opts.hint ? (
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {opts.hint}
          </p>
        ) : null}
        {opts.textarea ? (
          <textarea rows={5} {...common} />
        ) : (
          <input
            type={opts.type ?? 'text'}
            inputMode={opts.inputMode}
            autoComplete={opts.autoComplete}
            {...common}
          />
        )}
        {error ? (
          <p id={`${id}-error`} className="mt-1 font-semibold text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <form
      aria-label={t('formLabel')}
      noValidate
      className="mt-10 space-y-6"
      onSubmit={(e) => {
        void handleSubmit(onValid, () => undefined)(e)
      }}
    >
      {hasErrors ? (
        <p
          role="alert"
          className="rounded-md border-2 border-destructive p-3 font-semibold text-destructive"
        >
          {t('errorSummary')}
        </p>
      ) : null}

      {field('businessName', t('businessName'), { required: true, autoComplete: 'organization' })}
      {field('contactName', t('contactName'), { required: true, autoComplete: 'name' })}
      {field('email', t('email'), {
        required: true,
        type: 'email',
        inputMode: 'email',
        autoComplete: 'email',
        hint: t('emailHint'),
      })}
      {field('phone', t('phone'), {
        required: true,
        type: 'tel',
        inputMode: 'tel',
        autoComplete: 'tel',
        hint: t('phoneHint'),
      })}
      {field('whatsapp', t('whatsapp'), { type: 'tel', inputMode: 'tel', hint: t('whatsappHint') })}
      {field('website', t('website'), {
        type: 'url',
        inputMode: 'url',
        autoComplete: 'url',
        hint: t('websiteHint'),
      })}
      {field('intendedUse', t('intendedUse'), {
        required: true,
        textarea: true,
        hint: t('intendedUseHint', {
          min: formatInteger(LIMITS.intendedUse.min, locale),
          max: formatInteger(LIMITS.intendedUse.max, locale),
        }),
      })}
      {field('expectedProductCount', t('expectedProductCount'), {
        required: true,
        inputMode: 'numeric',
        hint: t('expectedProductCountHint'),
      })}

      <fieldset aria-describedby="gs-plan-hint">
        <legend className="font-semibold">
          {t('planLegend')}{' '}
          <span className="text-sm font-normal text-muted-foreground">({t('optional')})</span>
        </legend>
        <p id="gs-plan-hint" className="text-sm text-muted-foreground">
          {plans === null ? t('plansUnavailable') : t('planHint')}
        </p>
        {plans === undefined ? (
          <p className="mt-2 text-muted-foreground" role="status">
            {t('plansLoading')}
          </p>
        ) : plans && plans.length > 0 ? (
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {[...plans, null].map((p) => {
              const slug = p?.slug ?? ''
              return (
                <label
                  key={slug || 'none'}
                  className="flex min-h-11 cursor-pointer gap-3 rounded-md border-2 border-border p-3 has-[:checked]:border-accent has-[:checked]:bg-surface has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
                >
                  <input
                    type="radio"
                    name="plan"
                    value={slug}
                    checked={plan === slug}
                    onChange={() => {
                      setPlan(slug)
                      setValue('planSlug', slug)
                    }}
                    className="mt-1.5 size-4 accent-[var(--color-accent)]"
                  />
                  <span>
                    <span className="font-semibold">{p ? p.name : t('planNone')}</span>
                    {p?.badge ? (
                      <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-sm text-accent-foreground">
                        {p.badge}
                      </span>
                    ) : null}
                    {p ? (
                      <span className="block text-sm text-muted-foreground">
                        {[
                          p.monthlyPrice !== null
                            ? t('planPerMonth', { price: formatBdt(p.monthlyPrice, locale) })
                            : null,
                          p.trialDays > 0
                            ? t('planTrial', { days: formatInteger(p.trialDays, locale) })
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    ) : null}
                  </span>
                </label>
              )
            })}
          </div>
        ) : null}
      </fieldset>

      {problem ? (
        <div
          ref={problemRef}
          tabIndex={-1}
          role="alert"
          className="rounded-md border-2 border-destructive p-4 outline-none"
        >
          <ProblemText problem={problem} locale={locale} />
        </div>
      ) : null}

      <div>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? t('submitting') : t('submit')}
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">{t('notice')}</p>
      </div>
    </form>
  )
}

function ProblemText({ problem, locale }: { problem: Problem; locale: Locale }) {
  const t = useTranslations('GetStarted.problem')
  if (problem.status === 'network')
    return (
      <>
        <p className="font-bold">{t('networkTitle')}</p>
        <p>{t('networkBody')}</p>
      </>
    )
  if (problem.status === 'rate_limited')
    return (
      <>
        <p className="font-bold">{t('rateTitle')}</p>
        <p>
          {problem.retryAfter
            ? t('rateWait', {
                minutes: formatInteger(Math.max(1, Math.ceil(problem.retryAfter / 60)), locale),
              })
            : t('rateWaitUnknown')}
        </p>
      </>
    )
  const message = problem.status === 'general' ? problem.text : problem.message
  return (
    <>
      <p className="font-bold">{t('errorTitle')}</p>
      {message ? <p>{t('errorBody', { message })}</p> : null}
      {problem.status === 'error' && problem.requestId ? (
        <p className="text-sm">{t('reference', { id: problem.requestId })}</p>
      ) : null}
    </>
  )
}
