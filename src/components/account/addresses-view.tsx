'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocale, useTranslations } from 'next-intl'
import { useForm } from 'react-hook-form'
import { Plus } from 'lucide-react'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button } from '@/components/ui/button'
import { ADDRESSES_KEY } from '@/features/account/keys'
import {
  addressSchema,
  emptyAddress,
  fromAddress,
  toAddressInput,
  type AddressValues,
} from '@/features/account/schemas'
import type { Address } from '@/features/account/types'
import { useAccount } from '@/features/account/use-account'
import { DIVISIONS, districtLabel } from '@/features/checkout/districts'
import type { Locale } from '@/i18n/routing'
import { CheckField, inputClass, Notice, TextField } from './fields'

/** The shopper's saved addresses: add, edit, delete, choose the default. */
export function AddressesView() {
  const t = useTranslations('Account')
  const locale = useLocale() as Locale
  const errors = useErrorText()
  const account = useAccount()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Address | 'new' | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const query = useQuery({
    queryKey: ADDRESSES_KEY,
    queryFn: () => (account as NonNullable<typeof account>).accountApi.addresses(),
    enabled: Boolean(account),
    retry: false,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ADDRESSES_KEY })

  async function run(id: string, job: () => Promise<unknown>) {
    setBusy(id)
    setProblem(null)
    try {
      await job()
      await refresh()
    } catch (error) {
      setProblem(errors.of(error))
    } finally {
      setBusy(null)
      setConfirming(null)
    }
  }

  if (!account) return null
  return (
    <div className="grid max-w-2xl gap-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">{t('addressesTitle')}</h1>
        <div className="stitch mt-3 w-24" aria-hidden="true" />
      </header>
      <div className="empty:hidden" role="alert">
        {problem ? <Notice tone="error">{problem}</Notice> : null}
      </div>
      {query.isError ? (
        <div role="alert" className="grid gap-3">
          <p className="font-semibold text-destructive">{errors.of(query.error)}</p>
          <Button type="button" className="w-fit" onClick={() => void query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : !query.data ? (
        <p role="status" aria-busy="true" className="text-muted-foreground">
          {t('loading')}
        </p>
      ) : (
        <>
          {query.data.length === 0 && editing === null ? (
            <p>{t('addressesEmpty')}</p>
          ) : (
            <ul className="grid gap-4">
              {query.data.map((a) =>
                editing !== 'new' && editing?.id === a.id ? (
                  <li key={a.id}>
                    <AddressForm
                      initial={fromAddress(a)}
                      title={t('editAddress')}
                      onCancel={() => setEditing(null)}
                      onSave={async (input) => {
                        await account.accountApi.updateAddress(a.id, input)
                        setEditing(null)
                        await refresh()
                      }}
                    />
                  </li>
                ) : (
                  <li key={a.id} className="kantha-card">
                    <div className="relative grid gap-2">
                      <p className="flex flex-wrap items-center gap-2 font-bold">
                        {a.label || a.name}
                        {a.isDefault ? (
                          <span className="rounded-md bg-accent px-2 py-0.5 text-sm text-accent-foreground">
                            {t('defaultTag')}
                          </span>
                        ) : null}
                      </p>
                      <address className="not-italic">
                        {a.name}
                        <br />
                        {a.line1}
                        {a.line2 ? `, ${a.line2}` : ''}
                        <br />
                        {[a.area, districtLabel(a.district, locale), a.postalCode]
                          .filter(Boolean)
                          .join(', ')}
                        <br />
                        <span dir="ltr">{a.phone}</span>
                      </address>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setEditing(a)}
                          disabled={busy !== null}
                        >
                          {t('edit')}
                        </Button>
                        {a.isDefault ? null : (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busy !== null}
                            onClick={() =>
                              void run(a.id, () =>
                                account.accountApi.updateAddress(a.id, { isDefault: true }),
                              )
                            }
                          >
                            {t('setDefault')}
                          </Button>
                        )}
                        {confirming === a.id ? (
                          <span
                            className="flex flex-wrap items-center gap-2"
                            role="group"
                            aria-label={t('deleteConfirm')}
                          >
                            <span className="font-semibold">{t('deleteConfirm')}</span>
                            <Button
                              type="button"
                              variant="accent"
                              disabled={busy !== null}
                              onClick={() =>
                                void run(a.id, () => account.accountApi.deleteAddress(a.id))
                              }
                            >
                              {t('deleteYes')}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => setConfirming(null)}
                            >
                              {t('cancel')}
                            </Button>
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={busy !== null}
                            onClick={() => setConfirming(a.id)}
                          >
                            {t('delete')}
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}
          {editing === 'new' ? (
            <AddressForm
              initial={{ ...emptyAddress, isDefault: query.data.length === 0 }}
              title={t('newAddress')}
              onCancel={() => setEditing(null)}
              onSave={async (input) => {
                await account.accountApi.createAddress(input)
                setEditing(null)
                await refresh()
              }}
            />
          ) : (
            <Button type="button" size="lg" className="w-fit" onClick={() => setEditing('new')}>
              <Plus aria-hidden />
              {t('addAddress')}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

type Input = NonNullable<ReturnType<typeof toAddressInput>>

function AddressForm({
  initial,
  title,
  onSave,
  onCancel,
}: {
  initial: AddressValues
  title: string
  onSave: (input: Input) => Promise<void>
  onCancel: () => void
}) {
  const t = useTranslations('Account')
  const locale = useLocale() as Locale
  const errors = useErrorText()
  const uid = useId()
  const [problem, setProblem] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const form = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: initial,
  })
  const { register, handleSubmit, formState } = form
  useEffect(() => headingRef.current?.focus(), [])
  const fieldText = (m: unknown) => (typeof m === 'string' ? t(m as never) : undefined)

  async function onValid(v: AddressValues) {
    const input = toAddressInput(v)
    if (!input) return
    setProblem(null)
    try {
      await onSave(input)
    } catch (error) {
      setProblem(errors.of(error))
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onValid)(e)}
      noValidate
      className="kantha-card"
      aria-labelledby={`${uid}-h`}
    >
      <div className="relative grid gap-4">
        <h2
          id={`${uid}-h`}
          ref={headingRef}
          tabIndex={-1}
          className="text-xl font-bold outline-none"
        >
          {title}
        </h2>
        <div role="alert" className="empty:hidden">
          {problem ? <Notice tone="error">{problem}</Notice> : null}
        </div>
        <TextField
          id={`${uid}-label`}
          label={t('addressLabel')}
          hint={t('addressLabelHint')}
          optional={t('optional')}
          error={fieldText(formState.errors.label?.message)}
          {...register('label')}
        />
        <TextField
          id={`${uid}-name`}
          label={t('name')}
          autoComplete="name"
          error={fieldText(formState.errors.name?.message)}
          {...register('name')}
        />
        <TextField
          id={`${uid}-phone`}
          type="tel"
          inputMode="tel"
          label={t('phone')}
          placeholder="01XXXXXXXXX"
          autoComplete="tel"
          error={fieldText(formState.errors.phone?.message)}
          {...register('phone')}
        />
        <TextField
          id={`${uid}-line1`}
          label={t('line1')}
          autoComplete="address-line1"
          error={fieldText(formState.errors.line1?.message)}
          {...register('line1')}
        />
        <TextField
          id={`${uid}-line2`}
          label={t('line2')}
          optional={t('optional')}
          autoComplete="address-line2"
          error={fieldText(formState.errors.line2?.message)}
          {...register('line2')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={`${uid}-area`}
            label={t('area')}
            optional={t('optional')}
            autoComplete="address-level3"
            error={fieldText(formState.errors.area?.message)}
            {...register('area')}
          />
          <div>
            <label htmlFor={`${uid}-district`} className="font-semibold">
              {t('district')}
            </label>
            <select
              id={`${uid}-district`}
              autoComplete="address-level2"
              aria-invalid={formState.errors.district ? true : undefined}
              aria-describedby={formState.errors.district ? `${uid}-district-e` : undefined}
              {...register('district')}
              className={inputClass}
            >
              <option value="">{t('districtPlaceholder')}</option>
              {DIVISIONS.map((division) => (
                <optgroup key={division.id} label={locale === 'bn' ? division.bn : division.name}>
                  {division.districts.map((d) => (
                    <option key={d.name} value={d.name}>
                      {locale === 'bn' ? d.bn : d.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {formState.errors.district ? (
              <p id={`${uid}-district-e`} className="mt-1 font-semibold text-destructive">
                {fieldText(formState.errors.district.message)}
              </p>
            ) : null}
          </div>
        </div>
        <div className="sm:w-1/2">
          <TextField
            id={`${uid}-postal`}
            label={t('postalCode')}
            optional={t('optional')}
            inputMode="numeric"
            autoComplete="postal-code"
            error={fieldText(formState.errors.postalCode?.message)}
            {...register('postalCode')}
          />
        </div>
        <CheckField {...register('isDefault')}>{t('makeDefault')}</CheckField>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? t('saving') : t('save')}
          </Button>
          <Button type="button" variant="ghost" size="lg" onClick={onCancel}>
            {t('cancel')}
          </Button>
        </div>
      </div>
    </form>
  )
}
