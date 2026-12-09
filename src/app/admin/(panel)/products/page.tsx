import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { ProductList } from '@/components/admin/products/product-list'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Products' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/products', await searchParams)
  return (
    <AdminShell session={session} current="/admin/products">
      <div className="max-w-5xl">
        <ProductList />
      </div>
    </AdminShell>
  )
}
