'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useShippingZones } from '@/features/admin/settings-queries'
import {
  describeRate,
  describeRegions,
  emptyRate,
  emptyZone,
  rateFormValues,
  rateSchema,
  REGION_GROUPS,
  toRateBody,
  toZoneBody,
  zoneFormValues,
  zoneSchema,
  type RateFormValues,
  type ZoneFormValues,
} from '@/features/admin/settings-shipping'
import type { ShippingRateRow, ShippingZone } from '@/features/admin/types'
import { formatBdt } from '@/lib/format'
import {
  Badge,
  CheckRow,
  ConfirmDialog,
  EmptyState,
  ErrorPanel,
  Field,
  Loading,
  Modal,
  Notice,
  Select,
  TextInput,
} from '../ui'

const money = (paisa: number) => formatBdt(paisa, 'en')

export function ShippingView() {
  const { can } = usePermissions()
  const query = useShippingZones()
  const writable = can('shipping:write')
  const [zoneForm, setZoneForm] = useState<ShippingZone | 'new' | null>(null)
  const [rateForm, setRateForm] = useState<{ zone: ShippingZone; rate?: ShippingRateRow } | null>(
    null,
  )
  const [delZone, setDelZone] = useState<ShippingZone | null>(null)
  const [delRate, setDelRate] = useState<ShippingRateRow | null>(null)

  const removeZone = useStaffMutation({
    mutationFn: (z: ShippingZone) => staff.delete(`shipping-zones/${z.id}`),
    success: (_d, z) => `Zone "${z.name}" deleted.`,
    invalidate: [['settings', 'shipping']],
    onSuccess: () => setDelZone(null),
    onError: () => setDelZone(null),
  })
  const removeRate = useStaffMutation({
    mutationFn: (r: ShippingRateRow) => staff.delete(`shipping-rates/${r.id}`),
    success: (_d, r) => `Rate "${r.name}" deleted.`,
    invalidate: [['settings', 'shipping']],
    onSuccess: () => setDelRate(null),
    onError: () => setDelRate(null),
  })

  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading the shipping zones…" />
  const zones = query.data
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-muted-foreground">
          A zone is a part of Bangladesh with its delivery rates. At checkout the most specific zone
          wins: a district, then a division, then the rest of the country.
        </p>
        {writable ? (
          <Button type="button" onClick={() => setZoneForm('new')}>
            <Plus aria-hidden /> New zone
          </Button>
        ) : null}
      </div>
      {zones.length === 0 ? (
        <EmptyState title="No shipping zones yet">
          Shoppers cannot check out until there is a zone with a rate.
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {zones.map((z) => (
            <li key={z.id} data-testid="zone" className="rounded-md border-2 border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">{z.name}</h2>
                  <p className="text-sm text-muted-foreground">{describeRegions(z.regions)}</p>
                </div>
                {writable ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      aria-label={`Edit zone ${z.name}`}
                      onClick={() => setZoneForm(z)}
                    >
                      Edit zone
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Delete zone ${z.name}`}
                      onClick={() => setDelZone(z)}
                    >
                      Delete zone
                    </Button>
                  </div>
                ) : null}
              </div>
              <ul className="mt-3 divide-y divide-border">
                {z.rates.map((r) => (
                  <li
                    key={r.id}
                    data-testid="rate"
                    className="flex flex-wrap items-center gap-2 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">{r.name}</span>{' '}
                      <Badge>{r.type === 'flat' ? 'Flat' : 'By weight'}</Badge>
                      <p className="text-sm text-muted-foreground">{describeRate(r, money)}</p>
                    </div>
                    {writable ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          aria-label={`Edit rate ${r.name}`}
                          onClick={() => setRateForm({ zone: z, rate: r })}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          aria-label={`Delete rate ${r.name}`}
                          onClick={() => setDelRate(r)}
                        >
                          Delete
                        </Button>
                      </>
                    ) : null}
                  </li>
                ))}
                {z.rates.length === 0 ? (
                  <li className="py-2 text-muted-foreground">
                    No rates yet: shoppers here cannot check out.
                  </li>
                ) : null}
              </ul>
              {writable ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2"
                  aria-label={`Add a rate to ${z.name}`}
                  onClick={() => setRateForm({ zone: z })}
                >
                  <Plus aria-hidden /> Add rate
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {!writable ? <Notice>Your role can read shipping but not change it.</Notice> : null}

      <Modal
        open={zoneForm !== null}
        onOpenChange={(o) => !o && setZoneForm(null)}
        title={zoneForm === 'new' ? 'New zone' : 'Edit zone'}
      >
        {zoneForm ? (
          <ZoneForm
            zone={zoneForm === 'new' ? undefined : zoneForm}
            onDone={() => setZoneForm(null)}
          />
        ) : null}
      </Modal>
      <Modal
        open={rateForm !== null}
        onOpenChange={(o) => !o && setRateForm(null)}
        title={
          rateForm?.rate
            ? `Edit rate in ${rateForm.zone.name}`
            : `New rate in ${rateForm?.zone.name ?? ''}`
        }
      >
        {rateForm ? (
          <RateForm
            zone={rateForm.zone}
            {...(rateForm.rate ? { rate: rateForm.rate } : {})}
            onDone={() => setRateForm(null)}
          />
        ) : null}
      </Modal>
      <ConfirmDialog
        open={!!delZone}
        onOpenChange={(o) => !o && setDelZone(null)}
        title={`Delete zone "${delZone?.name ?? ''}"?`}
        description="Its rates go too. Orders already placed keep the rate they used."
        confirmLabel="Delete zone"
        busy={removeZone.isPending}
        onConfirm={() => delZone && removeZone.mutate(delZone)}
      />
      <ConfirmDialog
        open={!!delRate}
        onOpenChange={(o) => !o && setDelRate(null)}
        title={`Delete rate "${delRate?.name ?? ''}"?`}
        description="Shoppers will no longer be offered it. Orders already placed keep it."
        confirmLabel="Delete rate"
        busy={removeRate.isPending}
        onConfirm={() => delRate && removeRate.mutate(delRate)}
      />
    </div>
  )
}

function RegionPicker({
  value,
  onChange,
  error,
}: {
  value: string[]
  onChange: (v: string[]) => void
  error?: string | undefined
}) {
  const has = (c: string) => value.includes(c)
  const toggle = (c: string, on: boolean) =>
    onChange(on ? [...value, c] : value.filter((x) => x !== c))
  return (
    <fieldset
      className="rounded-md border-2 border-border p-3"
      aria-describedby={error ? 'regions-err' : undefined}
    >
      <legend className="px-1 font-semibold">Regions</legend>
      <p className="text-sm text-muted-foreground">
        {value.length === 0
          ? 'None chosen: this zone covers the rest of Bangladesh.'
          : `${value.length} chosen.`}
      </p>
      <div className="mt-2">
        {REGION_GROUPS.map((g) => (
          <details key={g.division.code} className="border-t border-border">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
              {g.division.label}
              {g.districts.some((d) => has(d.code)) || has(g.division.code) ? ' (some chosen)' : ''}
            </summary>
            <div className="pl-2">
              <CheckRow
                label={`All of ${g.division.label} division`}
                checked={has(g.division.code)}
                onChange={(e) => toggle(g.division.code, e.target.checked)}
              />
              {g.districts.map((d) => (
                <CheckRow
                  key={d.code}
                  label={d.label}
                  checked={has(d.code)}
                  onChange={(e) => toggle(d.code, e.target.checked)}
                />
              ))}
            </div>
          </details>
        ))}
      </div>
      {error ? (
        <p id="regions-err" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

function ZoneForm({ zone, onDone }: { zone?: ShippingZone | undefined; onDone: () => void }) {
  const form = useForm<ZoneFormValues>({
    resolver: zodResolver(zoneSchema),
    defaultValues: zone ? zoneFormValues(zone) : emptyZone,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control } = form
  const save = useStaffMutation({
    mutationFn: (v: ZoneFormValues) =>
      zone
        ? staff.patch<{ data: ShippingZone }>(`shipping-zones/${zone.id}`, toZoneBody(v))
        : staff.post<{ data: ShippingZone }>('shipping-zones', toZoneBody(v)),
    success: (d) => (zone ? `Zone "${d.data.name}" saved.` : `Zone "${d.data.name}" created.`),
    invalidate: [['settings', 'shipping']],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label={zone ? 'Edit zone' : 'New zone'}
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
    >
      <Field label="Name" required error={formState.errors.name?.message}>
        {(c) => <TextInput {...c} {...register('name')} />}
      </Field>
      <Field
        label="Order"
        hint="Smaller numbers come first. Empty means 0."
        error={formState.errors.sort?.message}
      >
        {(c) => <TextInput {...c} inputMode="numeric" autoComplete="off" {...register('sort')} />}
      </Field>
      <Controller
        control={control}
        name="regions"
        render={({ field }) => (
          <RegionPicker
            value={field.value}
            onChange={field.onChange}
            error={formState.errors.regions?.message}
          />
        )}
      />
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : zone ? 'Save zone' : 'Create zone'}
        </Button>
      </div>
    </form>
  )
}

function RateForm({
  zone,
  rate,
  onDone,
}: {
  zone: ShippingZone
  rate?: ShippingRateRow
  onDone: () => void
}) {
  const form = useForm<RateFormValues>({
    resolver: zodResolver(rateSchema),
    defaultValues: rate ? rateFormValues(rate) : emptyRate,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control } = form
  const { errors } = formState
  const type = useWatch({ control, name: 'type' })
  const save = useStaffMutation({
    mutationFn: (v: RateFormValues) =>
      rate
        ? staff.patch<{ data: ShippingRateRow }>(`shipping-rates/${rate.id}`, toRateBody(v))
        : staff.post<{ data: ShippingRateRow }>(`shipping-zones/${zone.id}/rates`, toRateBody(v)),
    success: (d) => (rate ? `Rate "${d.data.name}" saved.` : `Rate "${d.data.name}" added.`),
    invalidate: [['settings', 'shipping']],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label={rate ? 'Edit rate' : 'New rate'}
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
    >
      <Field
        label="Name"
        required
        hint="What shoppers see, like Standard delivery."
        error={errors.name?.message}
      >
        {(c) => <TextInput {...c} {...register('name')} />}
      </Field>
      <Field label="Kind of rate">
        {(c) => (
          <Select {...c} {...register('type')}>
            <option value="flat">Flat: one price for any cart</option>
            <option value="weight">By weight: a price for a weight range</option>
          </Select>
        )}
      </Field>
      <Field
        label="Price (৳)"
        required
        hint="In taka, like 80 or 120.50. Use 0 for free."
        error={errors.amount?.message}
      >
        {(c) => <TextInput {...c} inputMode="decimal" autoComplete="off" {...register('amount')} />}
      </Field>
      {type === 'weight' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Smallest weight (grams)"
            hint="Empty means 0."
            error={errors.minWeightG?.message}
          >
            {(c) => (
              <TextInput
                {...c}
                inputMode="numeric"
                autoComplete="off"
                {...register('minWeightG')}
              />
            )}
          </Field>
          <Field
            label="Largest weight (grams)"
            hint="Empty means no upper limit."
            error={errors.maxWeightG?.message}
          >
            {(c) => (
              <TextInput
                {...c}
                inputMode="numeric"
                autoComplete="off"
                {...register('maxWeightG')}
              />
            )}
          </Field>
        </div>
      ) : null}
      <Field
        label="Free over (৳)"
        hint="Optional. Free once the cart reaches this, after discounts."
        error={errors.freeOver?.message}
      >
        {(c) => (
          <TextInput {...c} inputMode="decimal" autoComplete="off" {...register('freeOver')} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fewest days" hint="Optional." error={errors.daysMin?.message}>
          {(c) => (
            <TextInput {...c} inputMode="numeric" autoComplete="off" {...register('daysMin')} />
          )}
        </Field>
        <Field label="Most days" hint="Optional." error={errors.daysMax?.message}>
          {(c) => (
            <TextInput {...c} inputMode="numeric" autoComplete="off" {...register('daysMax')} />
          )}
        </Field>
      </div>
      <CheckRow
        label="Cash on delivery allowed"
        hint="Untick to hide cash on delivery for this rate."
        {...register('codAllowed')}
      />
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : rate ? 'Save rate' : 'Add rate'}
        </Button>
      </div>
    </form>
  )
}
