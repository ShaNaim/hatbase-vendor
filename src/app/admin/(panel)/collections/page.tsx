import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CollectionsView } from '@/components/admin/catalog/collections-view'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Collections' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/collections', await searchParams)
  return (
    <AdminShell session={session} current="/admin/collections">
      <div className="max-w-5xl">
        <CollectionsView />
      </div>
    </AdminShell>
  )
}
