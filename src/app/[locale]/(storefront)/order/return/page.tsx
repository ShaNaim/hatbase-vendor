import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'
import { PaymentReturn } from '@/components/orders/payment-return'
import { asLocale } from '@/features/catalog/page-meta'

type Props = { params: Promise<{ locale: string }> }

export const metadata: Metadata = { robots: { index: false, follow: false } }

export default async function OrderReturnPage({ params }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <PaymentReturn />
    </div>
  )
}
