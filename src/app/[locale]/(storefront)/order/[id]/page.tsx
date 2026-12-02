import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { OrderView } from '@/components/orders/order-view'
import { asLocale } from '@/features/catalog/page-meta'

type Props = {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ returned?: string; pay?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Order' })
  return { title: t('metaTitle'), robots: { index: false, follow: false } }
}

export default async function OrderPage({ params, searchParams }: Props) {
  const { locale: raw, id } = await params
  const locale = asLocale(raw)
  if (!locale) notFound()
  setRequestLocale(locale)
  const sp = await searchParams
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <OrderView id={id.slice(0, 80)} returned={sp.returned === '1'} pay={sp.pay === '1'} />
    </div>
  )
}
