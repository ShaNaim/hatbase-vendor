import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { GetStartedForm } from '@/components/get-started/get-started-form'
import { isLocale } from '@/i18n/routing'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const t = await getTranslations({ locale, namespace: 'GetStarted' })
  return { title: t('metaTitle') }
}

export default async function GetStartedPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('GetStarted')
  return (
    <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="font-semibold text-primary">{t('eyebrow')}</p>
      <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
        {t('title')}
      </h1>
      <div className="stitch mt-4 w-24" aria-hidden="true" />
      <p className="mt-5 text-lg text-muted-foreground">{t('lead')}</p>
      <GetStartedForm />
    </section>
  )
}
