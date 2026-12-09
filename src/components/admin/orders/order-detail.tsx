'use client'

import { FileDown } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useStaffMutation, usePermissions } from '@/features/admin/hooks'
import { downloadInvoice } from '@/features/admin/invoice'
import { METHOD_LABEL, SOURCE_LABEL } from '@/features/admin/order-logic'
import { useOrder } from '@/features/admin/queries'
import type { OrderDetail } from '@/features/admin/types'
import { districtLabel } from '@/features/checkout/districts'
import { formatBdt, formatDateTime } from '@/lib/format'
import { ErrorPanel, Loading, Notice, PageHeader } from '../ui'
import { OrderBadges } from './badges'
import { PaymentsPanel } from './payments-panel'
import { RefundsPanel } from './refunds-panel'
import { ShipmentsPanel } from './shipments-panel'
import { StatusPanel } from './status-panel'
import { Timeline } from './timeline'

function Address({ a }: { a: NonNullable<OrderDetail['shippingAddress']> }) {
  return (
    <address className="not-italic">
      <p className="font-semibold">{a.name}</p>
      <p>{a.line1}</p>
      {a.line2 ? <p>{a.line2}</p> : null}
      <p>{[a.area, districtLabel(a.district, 'en'), a.postalCode].filter(Boolean).join(', ')}</p>
      <p>{a.phone}</p>
    </address>
  )
}

function Totals({ order }: { order: OrderDetail }) {
  const rows: [string, string][] = [
    ['Subtotal', formatBdt(order.subtotal, 'en')],
    ...(order.discountTotal > 0
      ? [
          [
            `Discount${order.coupon ? ` (${order.coupon.code})` : ''}`,
            `-${formatBdt(order.discountTotal, 'en')}`,
          ] as [string, string],
        ]
      : []),
    [
      `Shipping${order.shippingRate ? ` (${order.shippingRate.name})` : ''}`,
      formatBdt(order.shippingTotal, 'en'),
    ],
    ...(order.taxTotal > 0
      ? [
          [order.taxInclusive ? 'Tax (included)' : 'Tax', formatBdt(order.taxTotal, 'en')] as [
            string,
            string,
          ],
        ]
      : []),
  ]
  return (
    <dl className="mt-3 space-y-1">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t-2 border-border pt-2 text-lg font-bold">
        <dt>Total</dt>
        <dd data-testid="order-total">{formatBdt(order.grandTotal, 'en')}</dd>
      </div>
      {order.refundedTotal > 0 ? (
        <div className="flex justify-between gap-4">
          <dt>Refunded</dt>
          <dd>-{formatBdt(order.refundedTotal, 'en')}</dd>
        </div>
      ) : null}
    </dl>
  )
}

export function OrderDetailView({ id }: { id: string }) {
  const { can } = usePermissions()
  const query = useOrder(id)
  const [downloaded, setDownloaded] = useState('')
  const invoice = useStaffMutation({
    mutationFn: (o: OrderDetail) => downloadInvoice(o.id, o.number),
    success: (name) => `Invoice ${name} downloaded.`,
    onSuccess: (name) => setDownloaded(name),
  })

  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading the order…" />
  const order = query.data
  return (
    <div>
      <p className="mb-2">
        <Link href="/admin/orders" className="inline-flex min-h-11 items-center">
          ← All orders
        </Link>
      </p>
      <PageHeader title={`Order #${order.number}`}>
        <Button
          type="button"
          variant="outline"
          disabled={!can('orders:read') || invoice.isPending}
          onClick={() => invoice.mutate(order)}
        >
          <FileDown aria-hidden /> {invoice.isPending ? 'Preparing…' : 'Download invoice (PDF)'}
        </Button>
      </PageHeader>
      <p className="-mt-2 mb-6 flex flex-wrap items-center gap-2 text-muted-foreground">
        <OrderBadges order={order} />
        <span>
          Placed {formatDateTime(order.placedAt, 'en')} · {SOURCE_LABEL[order.source]}
        </span>
      </p>
      <p className="sr-only" role="status">
        {downloaded ? `Downloaded ${downloaded}` : ''}
      </p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <StatusPanel order={order} />

          <section aria-labelledby="items-h" className="rounded-md border-2 border-border p-4">
            <h2 id="items-h" className="text-xl font-bold">
              Items
            </h2>
            <ul className="mt-3 divide-y divide-border">
              {order.items.map((i) => (
                <li
                  key={i.id}
                  data-testid="order-item"
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{i.title}</p>
                    {i.variantTitle ? (
                      <p className="text-sm text-muted-foreground">{i.variantTitle}</p>
                    ) : null}
                    {i.sku ? <p className="text-sm text-muted-foreground">SKU {i.sku}</p> : null}
                  </div>
                  <p className="text-right">
                    {i.quantity} × {formatBdt(i.unitPrice, 'en')}
                    <span className="block font-bold">{formatBdt(i.total, 'en')}</span>
                  </p>
                </li>
              ))}
            </ul>
            <Totals order={order} />
          </section>

          <ShipmentsPanel order={order} />
          <Timeline orderId={order.id} />
        </div>

        <div className="min-w-0 space-y-6">
          <section aria-labelledby="cust-h" className="rounded-md border-2 border-border p-4">
            <h2 id="cust-h" className="text-xl font-bold">
              Customer
            </h2>
            <p className="mt-2 font-semibold">
              {order.customer.id && can('customers:read') ? (
                <Link
                  href={`/admin/customers/${order.customer.id}`}
                  className="inline-flex min-h-11 items-center"
                >
                  {order.customer.name}
                </Link>
              ) : (
                order.customer.name
              )}
            </p>
            {!order.customer.id ? (
              <p className="text-sm text-muted-foreground">Guest checkout: no account.</p>
            ) : null}
            {order.customer.phone ? <p>{order.customer.phone}</p> : null}
            {order.customer.email ? <p className="break-all">{order.customer.email}</p> : null}
            {order.customerNote ? (
              <p className="mt-2">
                <span className="font-semibold">Note from the customer:</span> {order.customerNote}
              </p>
            ) : null}
            <h3 className="mt-4 font-bold">Delivery address</h3>
            <Address a={order.shippingAddress} />
            {order.billingAddress ? (
              <>
                <h3 className="mt-4 font-bold">Billing address</h3>
                <Address a={order.billingAddress} />
              </>
            ) : null}
            <p className="mt-4 text-sm text-muted-foreground">
              {METHOD_LABEL[order.paymentMethod]}
              {order.whatsappOptIn ? ' · WhatsApp updates allowed' : ''}
            </p>
            {order.cancelReason ? (
              <Notice className="mt-3">Cancelled: {order.cancelReason}</Notice>
            ) : null}
          </section>
          <PaymentsPanel order={order} />
          <RefundsPanel order={order} />
        </div>
      </div>
    </div>
  )
}
