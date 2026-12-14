'use client'

import { Download } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { INVOICE_REASON, INVOICE_STATUS } from '@/features/admin/billing'
import { useInvoice } from '@/features/admin/billing-queries'
import { describeError } from '@/features/admin/errors'
import { useToast } from '@/features/admin/toast'
import { downloadBillingInvoice } from '@/features/admin/invoice'
import { formatBdt, formatDate } from '@/lib/format'
import { Badge, ErrorPanel, Loading, PageHeader } from '../ui'

export function InvoiceView({ id }: { id: string }) {
  const invoice = useInvoice(id)
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (invoice.isError)
    return <ErrorPanel error={invoice.error} onRetry={() => void invoice.refetch()} />
  if (invoice.isPending) return <Loading />
  const inv = invoice.data
  const status = INVOICE_STATUS[inv.status] ?? { word: inv.status, tone: 'quiet' as const }

  async function download() {
    setBusy(true)
    try {
      const name = await downloadBillingInvoice(inv.id, inv.number)
      toast.success(`Saved ${name}.`)
    } catch (error) {
      const p = describeError(error)
      toast.error(p.body ? `${p.title} ${p.body}` : p.title)
    }
    setBusy(false)
  }

  return (
    <div className="max-w-3xl">
      <p className="mb-3">
        <Link href="/admin/billing">Back to billing</Link>
      </p>
      <PageHeader title={`Invoice ${inv.number}`}>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void download()}>
          <Download aria-hidden /> {busy ? 'Preparing…' : 'Download PDF'}
        </Button>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={status.tone}>{status.word}</Badge>
        <span>{INVOICE_REASON[inv.reason] ?? inv.reason}</span>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <div>
          <dt className="text-sm font-semibold text-muted-foreground">Period</dt>
          <dd>
            {formatDate(inv.periodStart, 'en')} to {formatDate(inv.periodEnd, 'en')}
          </dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-muted-foreground">Due</dt>
          <dd>{formatDate(inv.dueAt, 'en')}</dd>
        </div>
        {inv.paidAt ? (
          <div>
            <dt className="text-sm font-semibold text-muted-foreground">Paid</dt>
            <dd>{formatDate(inv.paidAt, 'en')}</dd>
          </div>
        ) : null}
        {inv.voidedAt ? (
          <div>
            <dt className="text-sm font-semibold text-muted-foreground">Voided</dt>
            <dd>
              {formatDate(inv.voidedAt, 'en')}
              {inv.voidReason ? `: ${inv.voidReason}` : ''}
            </dd>
          </div>
        ) : null}
      </dl>

      <h2 className="mt-8 text-xl font-bold">Lines</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[28rem] text-left">
          <thead>
            <tr className="border-b-2 border-border">
              <th className="py-2 pr-3">Item</th>
              <th className="py-2 pr-3 text-right">Quantity</th>
              <th className="py-2 pr-3 text-right">Price</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((l) => (
              <tr key={l.id} className="border-b border-border">
                <td className="py-2 pr-3">{l.description}</td>
                <td className="py-2 pr-3 text-right">{l.quantity}</td>
                <td className="py-2 pr-3 text-right">{formatBdt(l.unitAmount, 'en')}</td>
                <td className="py-2 text-right">{formatBdt(l.amount, 'en')}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3} className="py-2 pr-3 text-right">
                Total
              </th>
              <td className="py-2 text-right font-bold">{formatBdt(inv.total, 'en')}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h2 className="mt-8 text-xl font-bold">Payments</h2>
      {inv.payments.length === 0 ? (
        <p className="mt-2 text-muted-foreground">No payment has been recorded.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border rounded-md border-2 border-border">
          {inv.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2 p-3">
              <span>
                {formatBdt(p.amount, 'en')} by {p.method}
                {p.reference ? ` (${p.reference})` : ''}
              </span>
              <span className="text-muted-foreground">{formatDate(p.paidAt, 'en')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
