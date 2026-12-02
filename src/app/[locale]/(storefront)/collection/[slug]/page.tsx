import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Breadcrumbs } from '@/components/storefront/breadcrumbs'
import { ProductListing } from '@/components/storefront/product-listing'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { getCollection } from '@/features/catalog/api'
import { isFiltered, parseFilters, type RawParams, type Sort } from '@/features/catalog/filters'
import { localise } from '@/features/catalog/localise'
import { asLocale, pageMetadata } from '@/features/catalog/page-meta'
import { htmlToText, truncate } from '@/features/catalog/sanitize'

type Props = {
  params: Promise<{ locale: string; slug: string }>
  searchParams: Promise<RawParams>
}

const SORTS: readonly Sort[] = ['position', 'newest', 'price_asc', 'price_desc', 'title']

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) return {}
  const result = await getCollection(slug)
  if (!result.ok) return {}
  const c = result.data
  const filters = parseFilters(await searchParams, { sorts: SORTS, defaultSort: 'position' })
  return pageMetadata({
    locale,
    path: `/collection/${slug}`,
    title: c.title,
    description: c.description ? truncate(htmlToText(c.description)) : undefined,
    image: c.image,
    noindex: isFiltered(filters),
  })
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const result = await getCollection(slug)
  if (!result.ok) return <CatalogErrorScreen error={result.error} />

  const c = result.data
  const [t, home, raw] = await Promise.all([
    getTranslations('Catalog'),
    getTranslations('Common'),
    searchParams,
  ])
  const filters = parseFilters(raw, { sorts: SORTS, defaultSort: 'position' })
  // Collections have no translations in the API (feedback 6): English with lang="en" in Bengali.
  const title = localise(undefined, locale, 'title', c.title)
  const description = localise(undefined, locale, 'description', c.description)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { name: home('home'), href: '/' },
          { name: t('shopTitle'), href: '/shop' },
          { name: title?.text ?? slug, href: null, lang: title?.lang },
        ]}
      />
      <p className="mt-2 font-semibold text-primary">{t('collection')}</p>
      <h1 className="text-3xl font-bold sm:text-4xl" lang={title?.lang}>
        {title?.text ?? slug}
      </h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      {description ? (
        <p className="mt-3 max-w-2xl text-muted-foreground" lang={description.lang}>
          {description.text}
        </p>
      ) : null}
      <div className="mt-6">
        <ProductListing
          locale={locale}
          path={`/collection/${slug}`}
          filters={filters}
          sorts={SORTS}
          defaultSort="position"
          fixed={{ collection: slug }}
        />
      </div>
    </div>
  )
}
