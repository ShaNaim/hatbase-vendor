import { getTranslations } from 'next-intl/server'
import { OrderView } from '@/components/orders/order-view'
import { requireCustomer } from '@/features/account/guard'
import { Link } from '@/i18n/navigation'
import { accountLocale, accountMetadata } from '../../../page-parts'

type Props = {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ returned?: string; pay?: string }>
}

export const dynamic = 'force-dynamic'
export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'ordersTitle')

/** A signed-in shopper's order: the same page as the guest's, opened with the session instead of a token. */
export default async function MyOrderPage({ params, searchParams }: Props) {
  const { id } = await params
  const locale = await accountLocale(params)
  await requireCustomer(locale, `/account/orders/${id.slice(0, 80)}`)
  const t = await getTranslations('Account')
  const sp = await searchParams
  return (
    <>
      <Link
        href="/account/orders"
        className="inline-flex min-h-11 items-center font-semibold underline"
      >
        {t('orderBack')}
      </Link>
      <OrderView id={id.slice(0, 80)} returned={sp.returned === '1'} pay={sp.pay === '1'} />
    </>
  )
}
