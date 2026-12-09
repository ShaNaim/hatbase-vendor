import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CategoryView } from '@/components/admin/catalog/category-view'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Categories' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/categories', await searchParams)
  return (
    <AdminShell session={session} current="/admin/categories">
      <div className="max-w-5xl">
        <CategoryView />
      </div>
    </AdminShell>
  )
}
