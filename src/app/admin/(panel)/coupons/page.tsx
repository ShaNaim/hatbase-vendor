import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { CouponList } from '@/components/admin/coupons/coupon-list'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Coupons' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  const session = await requireSession('/admin/coupons', await searchParams)
  return (
    <AdminShell session={session} current="/admin/coupons">
      <div className="max-w-5xl">
        <CouponList />
      </div>
    </AdminShell>
  )
}
