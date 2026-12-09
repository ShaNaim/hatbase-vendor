import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CouponEditor } from '@/components/admin/coupons/coupon-editor'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Edit coupon' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  const session = await requireSession(`/admin/coupons/${id}`, await searchParams)
  return (
    <AdminShell session={session} current="/admin/coupons">
      <div className="max-w-5xl">
        <CouponEditor id={id} />
      </div>
    </AdminShell>
  )
}
