import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { OrderDetailView } from '@/components/admin/orders/order-detail'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Order' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  const session = await requireSession(`/admin/orders/${id}`, await searchParams)
  return (
    <AdminShell session={session} current="/admin/orders">
      <div className="max-w-5xl">
        <OrderDetailView id={id} />
      </div>
    </AdminShell>
  )
}
