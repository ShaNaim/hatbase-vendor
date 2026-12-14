import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { InvoiceView } from '@/components/admin/billing/invoice-view'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Invoice' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  const session = await requireSession(`/admin/billing/invoices/${id}`, await searchParams)
  return (
    <AdminShell session={session} current="/admin/billing">
      <InvoiceView id={id} />
    </AdminShell>
  )
}
