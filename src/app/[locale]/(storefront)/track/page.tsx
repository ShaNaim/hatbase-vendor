import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { TrackForm } from '@/components/orders/track-form'
import { asLocale } from '@/features/catalog/page-meta'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Track' })
  return { title: t('title'), robots: { index: false, follow: false } }
}

export default async function TrackPage({ params }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const t = await getTranslations('Track')
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <p className="mt-3 max-w-2xl text-muted-foreground">{t('lead')}</p>
      <TrackForm />
    </div>
  )
}
