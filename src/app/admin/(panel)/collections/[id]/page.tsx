import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CollectionEditor } from '@/components/admin/catalog/collection-editor'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Edit collection' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  const session = await requireSession(`/admin/collections/${id}`, await searchParams)
  return (
    <AdminShell session={session} current="/admin/collections">
      <div className="max-w-5xl">
        <CollectionEditor id={id} />
      </div>
    </AdminShell>
  )
}
