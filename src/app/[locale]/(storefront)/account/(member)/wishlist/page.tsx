import { notFound } from 'next/navigation'
import { WishlistView } from '@/components/account/wishlist-view'
import { requireCustomer } from '@/features/account/guard'
import { getStoreInfo } from '@/features/catalog/api'
import { accountLocale, accountMetadata } from '../../page-parts'

type Props = { params: Promise<{ locale: string }> }

export const dynamic = 'force-dynamic'
export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'wishlistTitle')

export default async function WishlistPage({ params }: Props) {
  const locale = await accountLocale(params)
  // The plan decides: a store without wishlists has no such page.
  const info = await getStoreInfo()
  if (!info.ok || info.data.features['wishlist.enabled'] !== true) notFound()
  await requireCustomer(locale, '/account/wishlist')
  return <WishlistView />
}
