import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { BillingView } from '@/components/admin/billing/billing-view'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Billing' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/billing', await searchParams)
  return (
    <AdminShell session={session} current="/admin/billing">
      <BillingView />
    </AdminShell>
  )
}
