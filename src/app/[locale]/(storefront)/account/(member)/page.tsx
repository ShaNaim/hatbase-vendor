import { ProfileView } from '@/components/account/profile-view'
import { requireCustomer } from '@/features/account/guard'
import { accountLocale, accountMetadata } from '../page-parts'

type Props = { params: Promise<{ locale: string }> }

export const dynamic = 'force-dynamic'
export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'homeTitle')

export default async function AccountHome({ params }: Props) {
  await requireCustomer(await accountLocale(params), '/account')
  return <ProfileView />
}
