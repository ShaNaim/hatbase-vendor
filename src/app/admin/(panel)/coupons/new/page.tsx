import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CouponCreate } from '@/components/admin/coupons/coupon-editor'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'New coupon' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/coupons/new', await searchParams)
  return (
    <AdminShell session={session} current="/admin/coupons">
      <div className="max-w-5xl">
        <CouponCreate />
      </div>
    </AdminShell>
  )
}
