'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  customerFormValues,
  customerSchema,
  needsDisableConfirm,
  toCustomerPatch,
  type CustomerFormValues,
} from '@/features/admin/customer-form'
import { useCustomer, useCustomerOrders } from '@/features/admin/queries'
import type { CustomerDetail } from '@/features/admin/types'
import { districtLabel } from '@/features/checkout/districts'
import { formatBdt, formatDate, formatDateTime } from '@/lib/format'
import { OrderBadges } from '../orders/badges'
import {
  Badge,
  CheckRow,
  ConfirmDialog,
  ErrorPanel,
  Field,
  LoadMore,
  Loading,
  Notice,
  PageHeader,
  Select,
  TextArea,
  TextInput,
} from '../ui'

function EditForm({ customer }: { customer: CustomerDetail }) {
  const { can } = usePermissions()
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    values: customerFormValues(customer),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState } = form
  const { errors } = formState
  const [confirming, setConfirming] = useState<CustomerFormValues | null>(null)
  const save = useStaffMutation({
    mutationFn: (v: CustomerFormValues) =>
      staff.patch(`customers/${customer.id}`, toCustomerPatch(v)),
    success: (_d, v) =>
      v.status === 'disabled' && customer.status === 'active'
        ? 'Customer disabled. They are signed out everywhere.'
        : 'Customer saved.',
    invalidate: [['customers']],
    onSuccess: () => setConfirming(null),
    onError: () => setConfirming(null),
  })
  const writable = can('customers:write')
  return (
    <form
      noValidate
      aria-label="Customer details"
      onSubmit={handleSubmit((v) =>
        needsDisableConfirm(customer.status, v.status) ? setConfirming(v) : save.mutate(v),
      )}
      className="space-y-4 rounded-md border-2 border-border p-4"
    >
      <h2 className="text-xl font-bold">Details</h2>
      <p className="text-sm text-muted-foreground">
        Email, phone and password belong to the customer; only they can change them.
      </p>
      <fieldset disabled={!writable} className="min-w-0 space-y-4">
        <Field label="Name" required error={errors.name?.message}>
          {(c) => <TextInput {...c} autoComplete="off" {...register('name')} />}
        </Field>
        <Field
          label="Tags"
          hint="Separate with commas, such as vip, wholesale."
          error={errors.tags?.message}
        >
          {(c) => <TextInput {...c} autoComplete="off" {...register('tags')} />}
        </Field>
        <Field label="Private note" hint="Only staff see this." error={errors.note?.message}>
          {(c) => <TextArea {...c} rows={3} maxLength={2000} {...register('note')} />}
        </Field>
        <CheckRow
          label="Accepts marketing"
          hint="They agreed to promotional messages."
          {...register('acceptsMarketing')}
        />
        <Field label="Account" hint="A disabled customer is signed out and cannot sign in.">
          {(c) => (
            <Select {...c} {...register('status')}>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </Select>
          )}
        </Field>
      </fieldset>
      {!writable ? <Notice>Your role cannot change customers.</Notice> : null}
      <Button type="submit" disabled={!writable || save.isPending}>
        {save.isPending ? 'Saving…' : 'Save customer'}
      </Button>
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(o) => !o && setConfirming(null)}
        title={`Disable ${customer.name}?`}
        description="They are signed out of every device at once and cannot sign in until you enable them again. Their orders stay."
        confirmLabel="Disable customer"
        busy={save.isPending}
        onConfirm={() => confirming && save.mutate(confirming)}
      />
    </form>
  )
}

function History({ id }: { id: string }) {
  const orders = useCustomerOrders(id)
  const rows = orders.data?.pages.flatMap((p) => p.data) ?? []
  return (
    <section aria-labelledby="hist-h" className="rounded-md border-2 border-border p-4">
      <h2 id="hist-h" className="text-xl font-bold">
        Orders
      </h2>
      {orders.isError ? (
        <ErrorPanel error={orders.error} onRetry={() => void orders.refetch()} className="mt-3" />
      ) : orders.isPending ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="mt-2 text-muted-foreground">No orders yet.</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-border">
            {rows.map((o) => (
              <li
                key={o.id}
                data-testid="customer-order"
                className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div>
                  <Link
                    href={`/admin/orders/${o.id}`}
                    className="inline-flex min-h-11 items-center font-bold"
                  >
                    Order #{o.number}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(o.placedAt, 'en')}
                  </p>
                  <OrderBadges order={o} />
                </div>
                <p className="font-bold">{formatBdt(o.grandTotal, 'en')}</p>
              </li>
            ))}
          </ul>
          <LoadMore
            noun="orders"
            shown={rows.length}
            hasMore={!!orders.hasNextPage}
            loading={orders.isFetchingNextPage}
            onMore={() => void orders.fetchNextPage()}
          />
        </>
      )}
    </section>
  )
}

export function CustomerDetailView({ id }: { id: string }) {
  const { can } = usePermissions()
  const query = useCustomer(id)
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading the customer…" />
  const c = query.data
  return (
    <div>
      <p className="mb-2">
        <Link href="/admin/customers" className="inline-flex min-h-11 items-center">
          ← All customers
        </Link>
      </p>
      <PageHeader title={c.name}>
        {c.status === 'disabled' ? <Badge tone="bad">Disabled</Badge> : null}
      </PageHeader>
      <dl className="-mt-2 mb-6 grid gap-x-8 gap-y-1 sm:grid-cols-2">
        <div>
          <dt className="inline font-semibold">Email: </dt>
          <dd className="inline break-all">
            {c.email ?? 'none'}
            {c.email ? (c.emailVerified ? ' (verified)' : ' (not verified)') : ''}
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold">Phone: </dt>
          <dd className="inline">
            {c.phone ?? 'none'}
            {c.phone ? (c.phoneVerified ? ' (verified)' : ' (not verified)') : ''}
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold">Orders: </dt>
          <dd className="inline">{c.ordersCount}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Spent: </dt>
          <dd className="inline">{formatBdt(c.totalSpent, 'en')}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Joined: </dt>
          <dd className="inline">{formatDate(c.createdAt, 'en')}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">WhatsApp updates: </dt>
          <dd className="inline">{c.whatsappOptIn ? 'allowed' : 'not allowed'}</dd>
        </div>
      </dl>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <EditForm customer={c} />
          <section aria-labelledby="addr-h" className="rounded-md border-2 border-border p-4">
            <h2 id="addr-h" className="text-xl font-bold">
              Saved addresses
            </h2>
            {c.addresses.length === 0 ? (
              <p className="mt-2 text-muted-foreground">No saved addresses.</p>
            ) : (
              <ul className="mt-3 space-y-4">
                {c.addresses.map((a) => (
                  <li key={a.id} data-testid="customer-address">
                    <address className="not-italic">
                      <p className="font-semibold">
                        {a.label ?? a.name}{' '}
                        {a.isDefault ? <Badge tone="good">Default</Badge> : null}
                      </p>
                      <p>{a.name}</p>
                      <p>{a.line1}</p>
                      {a.line2 ? <p>{a.line2}</p> : null}
                      <p>
                        {[a.area, districtLabel(a.district, 'en'), a.postalCode]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      <p>{a.phone}</p>
                    </address>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        {can('orders:read') ? <History id={c.id} /> : <Notice>Your role cannot see orders.</Notice>}
      </div>
    </div>
  )
}
