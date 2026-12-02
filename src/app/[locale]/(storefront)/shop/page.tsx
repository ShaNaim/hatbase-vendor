import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Breadcrumbs } from '@/components/storefront/breadcrumbs'
import { ProductListing } from '@/components/storefront/product-listing'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { getCategories } from '@/features/catalog/api'
import { isFiltered, parseFilters, type RawParams, type Sort } from '@/features/catalog/filters'
import { buildNav, flattenCategories } from '@/features/catalog/nav'
import { asLocale, pageMetadata } from '@/features/catalog/page-meta'

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<RawParams> }

const SORTS: readonly Sort[] = ['newest', 'price_asc', 'price_desc', 'title']

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Catalog' })
  const filters = parseFilters(await searchParams, { sorts: SORTS, defaultSort: 'newest' })
  return pageMetadata({
    locale,
    path: '/shop',
    title: t('shopTitle'),
    description: t('shopLead'),
    noindex: isFiltered(filters),
  })
}

export default async function ShopPage({ params, searchParams }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const [t, categories, raw] = await Promise.all([
    getTranslations('Catalog'),
    getCategories(),
    searchParams,
  ])
  if (!categories.ok) return <CatalogErrorScreen error={categories.error} />

  const flat = flattenCategories(buildNav(categories.data, locale))
  const filters = parseFilters(raw, {
    sorts: SORTS,
    defaultSort: 'newest',
    categorySlugs: new Set(flat.map((c) => c.slug)),
  })
  const home = await getTranslations('Common')

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { name: home('home'), href: '/' },
          { name: t('shopTitle'), href: null },
        ]}
      />
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{t('shopTitle')}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <p className="mt-3 text-muted-foreground">{t('shopLead')}</p>
      <div className="mt-6">
        <ProductListing
          locale={locale}
          path="/shop"
          filters={filters}
          sorts={SORTS}
          defaultSort="newest"
          categories={flat.map((c) => ({ slug: c.slug, name: c.name, lang: c.lang }))}
        />
      </div>
    </div>
  )
}
