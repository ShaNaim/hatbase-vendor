import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Breadcrumbs } from '@/components/storefront/breadcrumbs'
import { HtmlContent } from '@/components/storefront/html-content'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { getPage } from '@/features/catalog/api'
import { localiseOr } from '@/features/catalog/localise'
import { asLocale, pageMetadata } from '@/features/catalog/page-meta'
import { htmlToText, truncate } from '@/features/catalog/sanitize'

type Props = { params: Promise<{ locale: string; slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) return {}
  const result = await getPage(slug)
  if (!result.ok) return {}
  const page = result.data
  const title = localiseOr(page.translations, locale, 'title', page.title).text
  const body = localiseOr(page.translations, locale, 'bodyHtml', page.bodyHtml).text
  return pageMetadata({
    locale,
    path: `/pages/${slug}`,
    title: page.seo?.title ?? title,
    description: page.seo?.description ?? (truncate(htmlToText(body)) || undefined),
    type: 'article',
  })
}

export default async function StorePageView({ params }: Props) {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const result = await getPage(slug)
  if (!result.ok) return <CatalogErrorScreen error={result.error} />

  const page = result.data
  const home = await getTranslations('Common')
  const title = localiseOr(page.translations, locale, 'title', page.title)
  const body = localiseOr(page.translations, locale, 'bodyHtml', page.bodyHtml)

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { name: home('home'), href: '/' },
          { name: title.text, href: null, lang: title.lang },
        ]}
      />
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl" lang={title.lang}>
        {title.text}
      </h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <HtmlContent html={body.text} lang={body.lang} className="mt-6" />
    </div>
  )
}
