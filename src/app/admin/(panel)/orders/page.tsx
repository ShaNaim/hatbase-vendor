import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { OrderList } from '@/components/admin/orders/order-list'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Orders' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/orders', await searchParams)
  return (
    <AdminShell session={session} current="/admin/orders">
      <div className="max-w-5xl">
        <OrderList />
      </div>
    </AdminShell>
  )
}
