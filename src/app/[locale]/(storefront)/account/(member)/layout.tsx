import { AccountShell } from '@/components/account/account-shell'
import { getStoreInfo } from '@/features/catalog/api'

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const info = await getStoreInfo()
  const wishlist = info.ok && info.data.features['wishlist.enabled'] === true
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <AccountShell wishlist={wishlist}>{children}</AccountShell>
    </div>
  )
}
