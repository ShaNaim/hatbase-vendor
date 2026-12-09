'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useAdminEnv, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useGateways, useStoreSettings } from '@/features/admin/settings-queries'
import {
  emptyGateway,
  gatewaySchema,
  maskedCredentials,
  paymentMethodsSummary,
  toGatewayBody,
  type GatewayFormValues,
} from '@/features/admin/settings-payments'
import type { Gateway } from '@/features/admin/types'
import {
  Badge,
  CheckRow,
  ConfirmDialog,
  ErrorPanel,
  Field,
  Loading,
  Notice,
  Select,
  TextInput,
} from '../ui'

export function PaymentsView() {
  const env = useAdminEnv()
  const gateways = useGateways()
  const store = useStoreSettings()
  if (gateways.isError)
    return <ErrorPanel error={gateways.error} onRetry={() => void gateways.refetch()} />
  if (gateways.isPending || store.isPending) return <Loading text="Loading payments…" />
  const gateway = gateways.data.find((g) => g.provider === 'sslcommerz')
  const methods = paymentMethodsSummary(env, store.data?.checkout.codEnabled ?? true, gateway)
  return (
    <div className="space-y-8">
      <section aria-labelledby="methods-h">
        <h2 id="methods-h" className="text-xl font-bold">
          What shoppers can use now ({env} mode)
        </h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {methods.map((m) => (
            <div key={m.label} className="rounded-md border-2 border-border p-3">
              <dt className="font-semibold">{m.label}</dt>
              <dd className="text-muted-foreground">{m.state}</dd>
            </div>
          ))}
        </dl>
      </section>

      {env === 'test' ? (
        <Notice>
          In test mode the platform always uses its own test gateway, so no real money moves and
          nothing you save for SSLCommerz is used. Switch to live mode to set up SSLCommerz for real
          payments.
        </Notice>
      ) : null}
      <GatewaySection gateway={gateway} live={env === 'live'} />
    </div>
  )
}

function GatewaySection({ gateway, live }: { gateway: Gateway | undefined; live: boolean }) {
  const { can } = usePermissions()
  const writable = can('store:write')
  const [confirm, setConfirm] = useState(false)
  const remove = useStaffMutation({
    mutationFn: () => staff.delete('payments/gateways/sslcommerz'),
    success: 'SSLCommerz removed.',
    invalidate: [['settings', 'gateways']],
    onSuccess: () => setConfirm(false),
    onError: () => setConfirm(false),
  })
  return (
    <section aria-labelledby="gw-h" className="space-y-4">
      <h2 id="gw-h" className="text-xl font-bold">
        SSLCommerz {live ? '' : '(for live mode)'}
      </h2>
      {gateway ? (
        <div className="rounded-md border-2 border-border p-4">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            Set up for the {gateway.env} shop
            <Badge tone={gateway.status === 'active' ? 'good' : 'quiet'}>
              {gateway.status === 'active' ? 'Active' : 'Disabled'}
            </Badge>
            {gateway.sandbox ? <Badge>Sandbox</Badge> : null}
          </p>
          <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {maskedCredentials(gateway).map((c) => (
              <div key={c.label}>
                <dt className="text-sm text-muted-foreground">{c.label}</dt>
                <dd className="font-mono">{c.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sm text-muted-foreground">
            The saved credentials are never shown in full.
          </p>
          {writable ? (
            <Button type="button" variant="ghost" className="mt-2" onClick={() => setConfirm(true)}>
              Remove SSLCommerz
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="text-muted-foreground">SSLCommerz is not set up for this mode.</p>
      )}
      {live && writable ? <GatewayForm gateway={gateway} /> : null}
      {!writable ? <Notice>Your role can read payments but not change them.</Notice> : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove SSLCommerz?"
        description="Online payment stops being offered. Payments already in flight cannot be checked or refunded until it is set up again."
        confirmLabel="Remove SSLCommerz"
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </section>
  )
}

function GatewayForm({ gateway }: { gateway: Gateway | undefined }) {
  const form = useForm<GatewayFormValues>({
    resolver: zodResolver(gatewaySchema),
    defaultValues: emptyGateway(gateway),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, reset } = form
  const { errors } = formState
  const save = useStaffMutation({
    mutationFn: (v: GatewayFormValues) =>
      staff.put<{ data: Gateway }>('payments/gateways/sslcommerz', toGatewayBody(v)),
    success: 'SSLCommerz saved.',
    invalidate: [['settings', 'gateways']],
    // The password never stays in the form after a save.
    onSuccess: () => reset(emptyGateway(gateway)),
  })
  return (
    <form
      noValidate
      aria-label="SSLCommerz credentials"
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4 rounded-md border-2 border-border p-4"
    >
      <p className="text-sm text-muted-foreground">
        Saving replaces the stored credentials, so type both again. They are sent encrypted and
        never shown again.
      </p>
      <Field label="Store ID" required error={errors.storeId?.message}>
        {(c) => <TextInput {...c} autoComplete="off" spellCheck={false} {...register('storeId')} />}
      </Field>
      <Field label="Store password" required error={errors.storePassword?.message}>
        {(c) => (
          <TextInput
            {...c}
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            {...register('storePassword')}
          />
        )}
      </Field>
      <CheckRow
        label="Sandbox"
        hint="Use SSLCommerz's practice servers, not real payments."
        {...register('sandbox')}
      />
      <Field label="Status">
        {(c) => (
          <Select {...c} {...register('status')}>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </Select>
        )}
      </Field>
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : 'Save SSLCommerz'}
      </Button>
    </form>
  )
}
