import { AdminShell } from '@/components/admin/admin-shell'
import { Dashboard } from '@/components/admin/dashboard/dashboard'
import { PageHeader } from '@/components/admin/ui'
import { requireSession } from '@/lib/session/server-session'

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function AdminHome({ searchParams }: Props) {
  const session = await requireSession('/admin', await searchParams)
  return (
    <AdminShell session={session} current="/admin">
      <div className="max-w-5xl">
        <PageHeader
          title="Dashboard"
          description={`Welcome, ${session.profile.staff.name}. This is ${session.profile.store.name} in ${session.env} mode.`}
        />
        <Dashboard />
      </div>
    </AdminShell>
  )
}
