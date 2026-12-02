import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { CheckoutForm, type Closed } from '@/components/checkout/checkout-form'
import { getStoreInfo } from '@/features/catalog/api'
import { asLocale } from '@/features/catalog/page-meta'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Checkout' })
  return { title: t('title'), robots: { index: false, follow: false } }
}

export default async function CheckoutPage({ params }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const [t, info] = await Promise.all([getTranslations('Checkout'), getStoreInfo()])
  // The shop's own words about itself are cached for a minute; the API re-checks everything
  // when the order is placed, so a stale value here only changes what the form offers first.
  const closed: Closed = !info.ok
    ? null
    : info.data.maintenanceMode
      ? 'maintenance'
      : info.data.status === 'read_only'
        ? 'read_only'
        : null
  const methods = info.ok
    ? info.data.paymentMethods.map((m) => ({ code: m.code, name: m.name }))
    : []
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <CheckoutForm paymentMethods={methods} closed={closed} />
    </div>
  )
}
