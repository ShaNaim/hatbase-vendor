'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocale, useTranslations } from 'next-intl'
import { useForm, useWatch } from 'react-hook-form'
import { Info } from 'lucide-react'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button } from '@/components/ui/button'
import { ME_KEY } from '@/features/account/keys'
import { profileSchema, type ProfileValues } from '@/features/account/schemas'
import type { Customer, ProfileInput } from '@/features/account/types'
import { useAccount } from '@/features/account/use-account'
import { Link } from '@/i18n/navigation'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { CheckField, inputClass, Notice, TextField, textLink } from './fields'

const valuesOf = (c: Customer): ProfileValues => ({
  name: c.name,
  email: c.email ?? '',
  currentPassword: '',
  locale: c.locale === 'en' || c.locale === 'bn' ? c.locale : '',
  acceptsMarketing: c.acceptsMarketing,
  whatsappOptIn: c.whatsappOptIn,
})

/** The shopper's details: read once, edited here, saved with PATCH. */
export function ProfileView() {
  const t = useTranslations('Account')
  const errors = useErrorText()
  const account = useAccount()
  const query = useQuery({
    queryKey: ME_KEY,
    queryFn: () => (account as NonNullable<typeof account>).accountApi.me(),
    enabled: Boolean(account),
    retry: false,
  })
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (query.data) headingRef.current?.focus()
  }, [query.data?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!account) return null
  if (query.isError)
    return (
      <div role="alert" className="grid gap-3">
        <p className="font-semibold text-destructive">{errors.of(query.error)}</p>
        <Button type="button" className="w-fit" onClick={() => void query.refetch()}>
          {t('retry')}
        </Button>
      </div>
    )
  if (!query.data)
    return (
      <p role="status" aria-busy="true" className="text-muted-foreground">
        {t('loading')}
      </p>
    )
  const customer = query.data
  return (
    <div className="grid max-w-xl gap-6">
      <header>
        <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold outline-none sm:text-4xl">
          {t('hello', { name: customer.name })}
        </h1>
        <div className="stitch mt-3 w-24" aria-hidden="true" />
      </header>
      {customer.email && !customer.emailVerified ? (
        <section className="rounded-lg border-2 border-accent p-4" aria-labelledby="unverified-h">
          <h2 id="unverified-h" className="flex gap-2 text-lg font-bold">
            <Info className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
            {t('unverifiedTitle')}
          </h2>
          <p className="mt-2">{t('unverifiedBody', { email: customer.email })}</p>
          <Link href="/account/verify-email" className={textLink}>
            {t('unverifiedLink')}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">{t('unverifiedResend')}</p>
        </section>
      ) : null}
      <ProfileForm key={customer.id} customer={customer} />
    </div>
  )
}

function ProfileForm({ customer }: { customer: Customer }) {
  const t = useTranslations('Account')
  const locale = useLocale()
  const errors = useErrorText()
  const account = useAccount()
  const queryClient = useQueryClient()
  const uid = useId()
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: valuesOf(customer),
  })
  const { register, handleSubmit, formState, control, setError, reset } = form
  const emailNow = useWatch({ control, name: 'email' }).trim().toLowerCase()
  const emailChanged = emailNow !== '' && emailNow !== (customer.email ?? '').toLowerCase()
  const hasPhone = Boolean(customer.phone)
  const fieldText = (m: unknown) => (typeof m === 'string' ? t(m as never) : undefined)

  useEffect(() => {
    if (problem || saved) noteRef.current?.focus()
  }, [problem, saved])

  async function onValid(v: ProfileValues) {
    if (!account) return
    setProblem(null)
    setSaved(null)
    // An account made with a code has no password, and the API then asks for none: send it only when typed.
    const body: ProfileInput = {
      name: v.name,
      locale: v.locale === '' ? null : v.locale,
      acceptsMarketing: v.acceptsMarketing,
      ...(hasPhone ? { whatsappOptIn: v.whatsappOptIn } : {}),
      ...(emailChanged
        ? {
            email: v.email.trim(),
            ...(v.currentPassword ? { currentPassword: v.currentPassword } : {}),
            returnUrl: `${window.location.origin}/${locale}/account/verify-email`,
          }
        : {}),
    }
    try {
      const updated = await account.accountApi.updateMe(body)
      queryClient.setQueryData(ME_KEY, updated)
      reset(valuesOf(updated))
      // The header's hint shows a first name: keep it current.
      void account.session.refreshHint()
      setSaved(emailChanged ? t('emailChanged', { email: updated.email ?? v.email }) : t('saved'))
    } catch (error) {
      const view = errors.of(error)
      if (error instanceof HaatbaseError && error.code === 'CURRENT_PASSWORD_INVALID')
        setError('currentPassword', { message: 'currentPasswordRequired' })
      setProblem(view)
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(onValid)(e)} noValidate className="grid gap-4">
      <h2 className="text-xl font-bold">{t('profileTitle')}</h2>
      <div ref={noteRef} tabIndex={-1} className="empty:hidden">
        {problem ? (
          <Notice tone="error" role="alert">
            {problem}
          </Notice>
        ) : null}
        {saved ? (
          <Notice tone="ok" role="status">
            {saved}
          </Notice>
        ) : null}
      </div>
      <TextField
        id={`${uid}-name`}
        label={t('fieldName')}
        autoComplete="name"
        error={fieldText(formState.errors.name?.message)}
        {...register('name')}
      />
      <TextField
        id={`${uid}-email`}
        type="email"
        inputMode="email"
        label={t('fieldEmail')}
        autoComplete="email"
        error={fieldText(formState.errors.email?.message)}
        {...register('email')}
      />
      {emailChanged ? (
        <TextField
          id={`${uid}-pw`}
          type="password"
          label={t('currentPassword')}
          hint={t('currentPasswordHint')}
          autoComplete="current-password"
          error={fieldText(formState.errors.currentPassword?.message)}
          {...register('currentPassword')}
        />
      ) : null}
      <div>
        <span className="font-semibold">{t('fieldPhone')}</span>
        <p className="mt-1 min-h-11 py-2" dir="ltr">
          {customer.phone ?? t('noPhone')}
        </p>
        <p className="text-sm text-muted-foreground">{t('phoneLocked')}</p>
      </div>
      <div>
        <label htmlFor={`${uid}-locale`} className="font-semibold">
          {t('fieldLocale')}
        </label>
        <select id={`${uid}-locale`} {...register('locale')} className={inputClass}>
          <option value="">{t('localeNone')}</option>
          <option value="en">{t('localeEn')}</option>
          <option value="bn">{t('localeBn')}</option>
        </select>
      </div>
      <CheckField {...register('acceptsMarketing')}>{t('marketing')}</CheckField>
      <div>
        <CheckField disabled={!hasPhone} {...register('whatsappOptIn')}>
          {t('whatsapp')}
        </CheckField>
        {hasPhone ? null : (
          <p className="ms-8 text-sm text-muted-foreground">{t('whatsappNeedsPhone')}</p>
        )}
      </div>
      <Button type="submit" size="lg" className="w-fit" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? t('saving') : t('save')}
      </Button>
    </form>
  )
}
