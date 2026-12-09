import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CsvPanel } from '@/components/admin/products/csv-panel'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Import and export products' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/products/csv', await searchParams)
  return (
    <AdminShell session={session} current="/admin/products">
      <div className="max-w-5xl">
        <CsvPanel />
      </div>
    </AdminShell>
  )
}
