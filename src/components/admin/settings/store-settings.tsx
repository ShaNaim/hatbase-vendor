'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useEntitlements, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  DAYS,
  readOnlyFacts,
  storeFormValues,
  storeSchema,
  toStorePatch,
  type StoreFormValues,
} from '@/features/admin/settings-store'
import { useStoreSettings } from '@/features/admin/settings-queries'
import type { StoreSettings } from '@/features/admin/types'
import { CheckRow, ErrorPanel, Field, Loading, Notice, TextArea, TextInput } from '../ui'

export function StoreSettingsView() {
  const query = useStoreSettings()
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading the store settings…" />
  return <StoreForm store={query.data} />
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-5 rounded-md border-2 border-border p-4">
      <legend className="px-1 text-lg font-bold">{title}</legend>
      {children}
    </fieldset>
  )
}

function StoreForm({ store }: { store: StoreSettings }) {
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const writable = can('store:write')
  const translate = plan.has('multi_language.enabled') && store.supportedLocales.includes('bn')
  const form = useForm<StoreFormValues>({
    resolver: zodResolver(storeSchema),
    values: storeFormValues(store),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control } = form
  const { errors } = formState
  const announcementOn = useWatch({ control, name: 'announcementEnabled' })
  const hours = useWatch({ control, name: 'hours' })

  const save = useStaffMutation({
    mutationFn: (v: StoreFormValues) =>
      staff.patch<{ data: StoreSettings }>('store', toStorePatch(v, store, { translate })),
    success: 'Store settings saved.',
    invalidate: [['settings', 'store']],
  })

  return (
    <div className="space-y-8">
      <form
        noValidate
        aria-label="Store settings"
        onSubmit={handleSubmit((v) => save.mutate(v))}
        className="space-y-6"
      >
        <fieldset disabled={!writable} className="min-w-0 space-y-6">
          <Group title="About the store">
            <Field
              label="Tagline"
              hint="One line under the name. At most 160 characters."
              error={errors.tagline?.message}
            >
              {(c) => <TextInput {...c} {...register('tagline')} />}
            </Field>
            <Field
              label="Description"
              hint="Shown on the home page and in search results."
              error={errors.description?.message}
            >
              {(c) => <TextArea {...c} rows={4} {...register('description')} />}
            </Field>
            <Field
              label="Search title"
              hint="The page title search engines show. At most 70 characters."
              error={errors.seoTitle?.message}
            >
              {(c) => <TextInput {...c} {...register('seoTitle')} />}
            </Field>
            <Field
              label="Search description"
              hint="At most 320 characters."
              error={errors.seoDescription?.message}
            >
              {(c) => <TextArea {...c} rows={3} {...register('seoDescription')} />}
            </Field>
          </Group>

          <Group title="Contact">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Email" error={errors.email?.message}>
                {(c) => <TextInput {...c} type="email" autoComplete="off" {...register('email')} />}
              </Field>
              <Field
                label="Phone"
                hint="Like 01712345678. Saved as +8801712345678."
                error={errors.phone?.message}
              >
                {(c) => <TextInput {...c} type="tel" autoComplete="off" {...register('phone')} />}
              </Field>
              <Field label="WhatsApp number" error={errors.whatsapp?.message}>
                {(c) => (
                  <TextInput {...c} type="tel" autoComplete="off" {...register('whatsapp')} />
                )}
              </Field>
              <Field
                label="Map link"
                hint="A Google Maps address, starting with https://."
                error={errors.mapsUrl?.message}
              >
                {(c) => <TextInput {...c} type="url" autoComplete="off" {...register('mapsUrl')} />}
              </Field>
            </div>
            <Field label="Address" error={errors.address?.message}>
              {(c) => <TextArea {...c} rows={3} {...register('address')} />}
            </Field>
          </Group>

          <Group title="Social links">
            <div className="grid gap-5 sm:grid-cols-2">
              {(
                [
                  ['facebook', 'Facebook'],
                  ['instagram', 'Instagram'],
                  ['tiktok', 'TikTok'],
                  ['youtube', 'YouTube'],
                  ['x', 'X'],
                ] as const
              ).map(([name, label]) => (
                <Field key={name} label={label} error={errors[name]?.message}>
                  {(c) => <TextInput {...c} type="url" autoComplete="off" {...register(name)} />}
                </Field>
              ))}
            </div>
          </Group>

          <Group title="Announcement bar">
            <CheckRow
              label="Show the announcement bar"
              hint="A line across the top of every page of the shop."
              {...register('announcementEnabled')}
            />
            <Field
              label="Announcement text"
              required={announcementOn}
              hint="At most 200 characters."
              error={errors.announcementText?.message}
            >
              {(c) => <TextInput {...c} {...register('announcementText')} />}
            </Field>
            <Field
              label="Announcement link"
              hint="Optional. Starts with https://."
              error={errors.announcementUrl?.message}
            >
              {(c) => (
                <TextInput {...c} type="url" autoComplete="off" {...register('announcementUrl')} />
              )}
            </Field>
          </Group>

          <Group title="Opening hours">
            <ul className="space-y-3">
              {DAYS.map(([day, label]) => (
                <li key={day} className="flex flex-wrap items-start gap-x-4 gap-y-1">
                  <span className="w-28 pt-3 font-semibold">{label}</span>
                  <CheckRow label="Closed" {...register(`hours.${day}.closed`)} />
                  {hours[day].closed ? null : (
                    <>
                      <Field label={`${label} opens`} error={errors.hours?.[day]?.open?.message}>
                        {(c) => <TextInput {...c} type="time" {...register(`hours.${day}.open`)} />}
                      </Field>
                      <Field label={`${label} closes`} error={errors.hours?.[day]?.close?.message}>
                        {(c) => (
                          <TextInput {...c} type="time" {...register(`hours.${day}.close`)} />
                        )}
                      </Field>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </Group>

          {translate ? (
            <Group title="Bengali text">
              <Field label="Tagline (Bengali)" error={errors.bnTagline?.message}>
                {(c) => <TextInput {...c} lang="bn" {...register('bnTagline')} />}
              </Field>
              <Field label="Description (Bengali)" error={errors.bnDescription?.message}>
                {(c) => <TextArea {...c} lang="bn" rows={4} {...register('bnDescription')} />}
              </Field>
              <Field label="Announcement (Bengali)" error={errors.bnAnnouncement?.message}>
                {(c) => <TextInput {...c} lang="bn" {...register('bnAnnouncement')} />}
              </Field>
            </Group>
          ) : (
            <Notice>Bengali text is not part of your plan, so only English can be edited.</Notice>
          )}
        </fieldset>
        {!writable ? (
          <Notice>Your role can read the store settings but not change them.</Notice>
        ) : null}
        <Button type="submit" disabled={!writable || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save store settings'}
        </Button>
      </form>

      <section aria-labelledby="fixed-heading">
        <h2 id="fixed-heading" className="text-xl font-bold">
          Set by the platform
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          These are fixed here: changing them affects live orders, so they are managed with the
          platform.
        </p>
        <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {readOnlyFacts(store).map((f) => (
            <div key={f.label}>
              <dt className="text-sm text-muted-foreground">{f.label}</dt>
              <dd className="font-semibold">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
