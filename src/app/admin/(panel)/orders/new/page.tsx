import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { ManualOrder } from '@/components/admin/orders/manual-order'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'New phone order' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/orders/new', await searchParams)
  return (
    <AdminShell session={session} current="/admin/orders">
      <div className="max-w-5xl">
        <ManualOrder />
      </div>
    </AdminShell>
  )
}
