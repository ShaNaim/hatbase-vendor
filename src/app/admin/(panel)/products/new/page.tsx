import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { ProductForm } from '@/components/admin/products/product-form'
import { PageHeader } from '@/components/admin/ui'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'New product' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/products/new', await searchParams)
  return (
    <AdminShell session={session} current="/admin/products">
      <div className="max-w-5xl">
        <PageHeader title="New product" />
        <ProductForm />
      </div>
    </AdminShell>
  )
}
