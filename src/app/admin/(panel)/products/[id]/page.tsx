import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { ProductEditor } from '@/components/admin/products/product-editor'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Edit product' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  const session = await requireSession(`/admin/products/${id}`, await searchParams)
  return (
    <AdminShell session={session} current="/admin/products">
      <div className="max-w-5xl">
        <ProductEditor id={id} />
      </div>
    </AdminShell>
  )
}
