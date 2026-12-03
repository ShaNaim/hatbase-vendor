import { OrdersView } from '@/components/account/orders-view'
import { requireCustomer } from '@/features/account/guard'
import { accountLocale, accountMetadata } from '../../page-parts'

type Props = { params: Promise<{ locale: string }> }

export const dynamic = 'force-dynamic'
export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'ordersTitle')

export default async function OrdersPage({ params }: Props) {
  await requireCustomer(await accountLocale(params), '/account/orders')
  return <OrdersView />
}
