import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CustomerList } from '@/components/admin/customers/customer-list'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Customers' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/customers', await searchParams)
  return (
    <AdminShell session={session} current="/admin/customers">
      <div className="max-w-5xl">
        <CustomerList />
      </div>
    </AdminShell>
  )
}
