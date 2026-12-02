import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { RecoverView } from '@/components/orders/recover-view'
import { asLocale } from '@/features/catalog/page-meta'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Recover' })
  // The address holds a one-time token: keep it out of search and out of referrers.
  return {
    title: t('title'),
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
  }
}

export default async function RecoverPage({ params }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const t = await getTranslations('Recover')
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <RecoverView />
    </div>
  )
}
