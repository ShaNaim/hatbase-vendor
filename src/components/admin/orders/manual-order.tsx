'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { errorLine } from '@/features/admin/errors'
import { useAdminEnv, usePermissions } from '@/features/admin/hooks'
import {
  attemptsFor,
  createIdempotentSubmitter,
  type SubmitOutcome,
} from '@/features/admin/idempotent-submit'
import {
  addLine,
  emptyManualOrder,
  manualOrderSchema,
  overStock,
  removeLine,
  setQuantity,
  toManualOrderBody,
  type ManualOrderValues,
  type OrderLine,
} from '@/features/admin/manual-order'
import { useProduct, useProducts, useShippingZones } from '@/features/admin/queries'
import { useToast } from '@/features/admin/toast'
import type { ManualOrderBody, OrderDetail, ProductRow } from '@/features/admin/types'
import { DIVISIONS } from '@/features/checkout/districts'
import { formatBdt } from '@/lib/format'
import {
  CheckRow,
  ErrorPanel,
  Field,
  Loading,
  Notice,
  PageHeader,
  Select,
  TextArea,
  TextInput,
} from '../ui'

/** One product's variants, loaded when staff open it. */
function VariantChoices({
  product,
  onAdd,
}: {
  product: ProductRow
  onAdd: (line: Omit<OrderLine, 'quantity'>) => void
}) {
  const detail = useProduct(product.id)
  if (detail.isError)
    return <ErrorPanel error={detail.error} onRetry={() => void detail.refetch()} />
  if (detail.isPending) return <Loading text="Loading variants…" />
  return (
    <ul
      className="divide-y divide-border rounded-md border-2 border-border"
      aria-label={`Variants of ${product.title}`}
    >
      {detail.data.variants.map((v) => {
        const title = v.isDefault ? 'Standard' : v.title
        return (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 p-2">
            <span className="min-w-0">
              <span className="block font-semibold">{title}</span>
              <span className="text-sm text-muted-foreground">
                {formatBdt(v.price, 'en')} ·{' '}
                {v.trackInventory ? `${v.stock} in stock` : 'stock not tracked'}
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              aria-label={`Add ${product.title} ${title}`}
              onClick={() =>
                onAdd({
                  variantId: v.id,
                  productTitle: product.title,
                  variantTitle: title,
                  sku: v.sku,
                  unitPrice: v.price,
                  stock: v.stock,
                  trackInventory: v.trackInventory && !v.allowBackorder,
                })
              }
            >
              Add
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

function ProductSearch({
  onAdd,
  error,
}: {
  onAdd: (line: Omit<OrderLine, 'quantity'>) => void
  error: string | undefined
}) {
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const results = useProducts({ q: term.trim(), status: 'active', categoryId: '', lowStock: '' })
  const rows = (results.data?.pages[0]?.data ?? []).slice(0, 8)
  return (
    <div className="space-y-3">
      <Field label="Find a product" hint="Type part of a name or SKU." error={error}>
        {(c) => (
          <TextInput
            {...c}
            type="search"
            autoComplete="off"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        )}
      </Field>
      {results.isError ? (
        <ErrorPanel error={results.error} onRetry={() => void results.refetch()} />
      ) : (
        <ul
          className="divide-y divide-border rounded-md border-2 border-border"
          aria-label="Matching products"
        >
          {rows.map((p) => (
            <li key={p.id} className="space-y-2 p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-semibold">{p.title}</span>
                <Button
                  type="button"
                  variant="ghost"
                  aria-expanded={open === p.id}
                  onClick={() => setOpen(open === p.id ? null : p.id)}
                >
                  {open === p.id ? 'Hide variants' : 'Choose variant'}
                </Button>
              </div>
              {open === p.id ? <VariantChoices product={p} onAdd={onAdd} /> : null}
            </li>
          ))}
          {rows.length === 0 && !results.isPending ? (
            <li className="p-2 text-muted-foreground">No active products found.</li>
          ) : null}
        </ul>
      )}
    </div>
  )
}

type Sent = ManualOrderBody

export function ManualOrder() {
  const env = useAdminEnv()
  const router = useRouter()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { can, ready } = usePermissions()
  const zones = useShippingZones(ready && can('shipping:read'))
  const [lines, setLines] = useState<OrderLine[]>([])
  const [linesError, setLinesError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | undefined>()

  const form = useForm<ManualOrderValues>({
    resolver: zodResolver(manualOrderSchema),
    defaultValues: emptyManualOrder,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control } = form
  const { errors } = formState
  const shipping = useWatch({ control, name: 'shipping' })

  const [submitter] = useState(() =>
    createIdempotentSubmitter<Sent, OrderDetail>({
      attempts: attemptsFor(`manual-order.${env}`),
      send: async (key, body) =>
        (await staff.post<{ data: OrderDetail }>('orders', body, { idempotencyKey: key })).data,
    }),
  )
  // An attempt left unanswered (here, or before a reload): the form is locked and "Send again"
  // sends exactly that stored order with its key, whatever the fields say now.
  const [uncertain, setUncertain] = useState(() => submitter.stored() !== null)

  async function place(values: ManualOrderValues) {
    if (lines.length === 0) {
      setLinesError('Add at least one product.')
      document.querySelector<HTMLInputElement>('#manual-order-items input[type="search"]')?.focus()
      return
    }
    setLinesError(undefined)
    const body = toManualOrderBody(values, lines)
    if (!body) return
    setBusy(true)
    setFailure(undefined)
    settle(await submitter.submit(body))
  }

  async function sendAgain() {
    const again = submitter.resend()
    if (!again) {
      setUncertain(false)
      return
    }
    setBusy(true)
    setFailure(undefined)
    settle(await again)
  }

  function settle(outcome: SubmitOutcome<OrderDetail>) {
    setBusy(false)
    if (outcome.kind === 'done') {
      setUncertain(false)
      toast.success(`Order #${outcome.result.number} created.`)
      void queryClient.invalidateQueries({ queryKey: ['admin', env, 'orders'] })
      router.push(`/admin/orders/${outcome.result.id}`)
    } else if (outcome.kind === 'rejected') {
      setUncertain(false)
      setFailure(
        outcome.error.code === 'INSUFFICIENT_STOCK'
          ? 'There is not enough stock for one of the items. Lower its quantity or remove it.'
          : errorLine(outcome.error),
      )
    } else {
      setUncertain(true)
    }
  }

  const rates = (zones.data ?? []).flatMap((z) =>
    z.rates
      .filter((r) => r.codAllowed)
      .map((r) => ({ id: r.id, label: `${z.name}: ${r.name} (${formatBdt(r.amount, 'en')})` })),
  )
  const writable = can('orders:write')

  return (
    <div>
      <p className="mb-2">
        <Link href="/admin/orders" className="inline-flex min-h-11 items-center">
          ← All orders
        </Link>
      </p>
      <PageHeader
        title="New phone order"
        description="Take an order over the phone. It is cash on delivery and the customer is treated as a guest."
      />
      {!writable ? <Notice className="mb-4">Your role cannot create orders.</Notice> : null}
      <form
        noValidate
        aria-label="New phone order"
        onSubmit={handleSubmit((v) => void place(v))}
        className="space-y-8"
      >
        <fieldset disabled={!writable || uncertain || busy} className="min-w-0 space-y-8">
          <section aria-labelledby="mo-items" className="space-y-4">
            <h2 id="mo-items" className="text-xl font-bold">
              Items
            </h2>
            <div id="manual-order-items">
              <ProductSearch
                error={linesError}
                onAdd={(l) => {
                  setLines((cur) => addLine(cur, l))
                  setLinesError(undefined)
                }}
              />
            </div>
            {lines.length > 0 ? (
              <ul
                className="divide-y divide-border rounded-md border-2 border-border"
                aria-label="Order items"
              >
                {lines.map((l) => (
                  <li
                    key={l.variantId}
                    data-testid="manual-line"
                    className="grid gap-2 p-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">{l.productTitle}</p>
                      <p className="text-sm text-muted-foreground">
                        {l.variantTitle} · {formatBdt(l.unitPrice, 'en')} each
                      </p>
                      {overStock(l) ? (
                        <p className="text-sm font-semibold text-destructive">
                          Only {l.stock} in stock.
                        </p>
                      ) : null}
                    </div>
                    <Field label="Quantity">
                      {(c) => (
                        <TextInput
                          {...c}
                          inputMode="numeric"
                          autoComplete="off"
                          defaultValue={String(l.quantity)}
                          onChange={(e) =>
                            setLines((cur) => setQuantity(cur, l.variantId, e.target.value))
                          }
                          onBlur={(e) => {
                            // Typing can pass through an empty box; settle on the real quantity.
                            e.target.value = String(l.quantity)
                          }}
                        />
                      )}
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Remove ${l.productTitle} ${l.variantTitle}`}
                      onClick={() => setLines((cur) => removeLine(cur, l.variantId))}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-sm text-muted-foreground">
              Prices and totals are worked out by the platform when you place the order.
            </p>
          </section>

          <section aria-labelledby="mo-cust" className="space-y-4">
            <h2 id="mo-cust" className="text-xl font-bold">
              Customer and delivery
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Phone number"
                required
                hint="Like 01712345678."
                error={errors.phone?.message}
              >
                {(c) => <TextInput {...c} type="tel" autoComplete="off" {...register('phone')} />}
              </Field>
              <Field label="Email" hint="Optional." error={errors.email?.message}>
                {(c) => <TextInput {...c} type="email" autoComplete="off" {...register('email')} />}
              </Field>
              <Field
                label="Full name"
                required
                error={errors.name?.message}
                className="sm:col-span-2"
              >
                {(c) => <TextInput {...c} autoComplete="off" {...register('name')} />}
              </Field>
              <Field
                label="Address"
                required
                error={errors.line1?.message}
                className="sm:col-span-2"
              >
                {(c) => <TextInput {...c} autoComplete="off" {...register('line1')} />}
              </Field>
              <Field label="Address line 2" error={errors.line2?.message}>
                {(c) => <TextInput {...c} autoComplete="off" {...register('line2')} />}
              </Field>
              <Field label="Area" error={errors.area?.message}>
                {(c) => <TextInput {...c} autoComplete="off" {...register('area')} />}
              </Field>
              <Field label="District" required error={errors.district?.message}>
                {(c) => (
                  <Select {...c} {...register('district')}>
                    <option value="">Choose a district</option>
                    {DIVISIONS.map((d) => (
                      <optgroup key={d.id} label={d.name}>
                        {d.districts.map((x) => (
                          <option key={x.name} value={x.name}>
                            {x.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Postal code" error={errors.postalCode?.message}>
                {(c) => (
                  <TextInput
                    {...c}
                    inputMode="numeric"
                    autoComplete="off"
                    {...register('postalCode')}
                  />
                )}
              </Field>
            </div>
            <CheckRow label="Customer agreed to WhatsApp updates" {...register('whatsappOptIn')} />
          </section>

          <section aria-labelledby="mo-ship" className="space-y-4">
            <h2 id="mo-ship" className="text-xl font-bold">
              Shipping, coupon and note
            </h2>
            <Field
              label="Shipping"
              required
              hint="The platform checks the rate fits the address."
              error={errors.shipping?.message}
            >
              {(c) => (
                <Select {...c} {...register('shipping')}>
                  <option value="">Choose…</option>
                  {rates.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                  <option value="manual">Enter the charge by hand</option>
                </Select>
              )}
            </Field>
            {zones.isError ? (
              <Notice>
                The shipping rates could not be loaded. You can still enter the charge by hand.
              </Notice>
            ) : null}
            {!can('shipping:read') ? (
              <Notice>Your role cannot read shipping rates, so enter the charge by hand.</Notice>
            ) : null}
            {shipping === 'manual' ? (
              <Field
                label="Shipping charge (৳)"
                required
                hint="Use 0 for free delivery."
                error={errors.shippingAmount?.message}
              >
                {(c) => (
                  <TextInput
                    {...c}
                    inputMode="decimal"
                    autoComplete="off"
                    {...register('shippingAmount')}
                  />
                )}
              </Field>
            ) : null}
            <Field label="Coupon code" hint="Optional." error={errors.couponCode?.message}>
              {(c) => (
                <TextInput
                  {...c}
                  autoComplete="off"
                  spellCheck={false}
                  {...register('couponCode')}
                />
              )}
            </Field>
            <Field
              label="Note on the order"
              hint="Optional. Shown on the order."
              error={errors.customerNote?.message}
            >
              {(c) => <TextArea {...c} rows={3} maxLength={500} {...register('customerNote')} />}
            </Field>
          </section>
        </fieldset>

        {failure ? (
          <p role="alert" className="font-semibold text-destructive">
            {failure}
          </p>
        ) : null}
        {uncertain ? (
          <div role="alert" className="rounded-md border-2 border-destructive p-3">
            <p className="font-bold text-destructive">We did not get an answer.</p>
            <p>
              The order may or may not have been placed. Pressing &quot;Send again&quot; sends the
              same order with the same key, so it cannot be placed twice. Or check the{' '}
              <Link href="/admin/orders">orders list</Link> first.
            </p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-3">
          {uncertain ? (
            <Button type="button" disabled={!writable || busy} onClick={() => void sendAgain()}>
              {busy ? 'Placing…' : 'Send again'}
            </Button>
          ) : (
            <Button type="submit" disabled={!writable || busy}>
              {busy ? 'Placing…' : 'Place order'}
            </Button>
          )}
          {uncertain ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                submitter.discard()
                setUncertain(false)
              }}
            >
              Start over (I checked: it was not placed)
            </Button>
          ) : null}
          <Button asChild variant="ghost">
            <Link href="/admin/orders">Cancel</Link>
          </Button>
        </div>
      </form>
    </div>
  )
}
