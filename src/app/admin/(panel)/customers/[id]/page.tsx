import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CustomerDetailView } from '@/components/admin/customers/customer-detail'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Customer' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  const session = await requireSession(`/admin/customers/${id}`, await searchParams)
  return (
    <AdminShell session={session} current="/admin/customers">
      <div className="max-w-5xl">
        <CustomerDetailView id={id} />
      </div>
    </AdminShell>
  )
}
