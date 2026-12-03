import { AddressesView } from '@/components/account/addresses-view'
import { requireCustomer } from '@/features/account/guard'
import { accountLocale, accountMetadata } from '../../page-parts'

type Props = { params: Promise<{ locale: string }> }

export const dynamic = 'force-dynamic'
export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'addressesTitle')

export default async function AddressesPage({ params }: Props) {
  await requireCustomer(await accountLocale(params), '/account/addresses')
  return <AddressesView />
}
