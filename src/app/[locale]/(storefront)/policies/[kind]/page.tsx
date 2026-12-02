import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Breadcrumbs } from '@/components/storefront/breadcrumbs'
import { HtmlContent } from '@/components/storefront/html-content'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { getStoreInfo } from '@/features/catalog/api'
import { localise } from '@/features/catalog/localise'
import { asLocale, pageMetadata } from '@/features/catalog/page-meta'
import { htmlToText, truncate } from '@/features/catalog/sanitize'

type Props = { params: Promise<{ locale: string; kind: string }> }

const KINDS = ['returns', 'shipping', 'privacy', 'terms'] as const
type Kind = (typeof KINDS)[number]
const isKind = (v: string): v is Kind => (KINDS as readonly string[]).includes(v)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale, kind } = await params
  const locale = asLocale(rawLocale)
  if (!locale || !isKind(kind)) return {}
  const [t, info] = await Promise.all([
    getTranslations({ locale, namespace: 'Policies' }),
    getStoreInfo(),
  ])
  if (!info.ok) return {}
  const body = localise(
    info.data.translations,
    locale,
    `policies.${kind}`,
    info.data.policies?.[kind],
  )
  if (!body) return {}
  return pageMetadata({
    locale,
    path: `/policies/${kind}`,
    title: t(kind),
    description: truncate(htmlToText(body.text)) || undefined,
    type: 'article',
  })
}

export default async function PolicyPage({ params }: Props) {
  const { locale: rawLocale, kind } = await params
  const locale = asLocale(rawLocale)
  if (!locale || !isKind(kind)) notFound()
  setRequestLocale(locale)
  const info = await getStoreInfo()
  if (!info.ok) return <CatalogErrorScreen error={info.error} />

  // A policy the store left empty is a 404, not an empty page.
  const body = localise(
    info.data.translations,
    locale,
    `policies.${kind}`,
    info.data.policies?.[kind],
  )
  if (!body) notFound()
  const [t, home] = await Promise.all([getTranslations('Policies'), getTranslations('Common')])

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { name: home('home'), href: '/' },
          { name: t(kind), href: null },
        ]}
      />
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{t(kind)}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <HtmlContent html={body.text} lang={body.lang} className="mt-6" />
    </div>
  )
}
