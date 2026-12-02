import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { ProductListing } from '@/components/storefront/product-listing'
import { SearchForm } from '@/components/storefront/search-form'
import { buttonVariants } from '@/components/ui/button'
import { searchStore } from '@/features/catalog/api'
import { parseFilters, type RawParams, type Sort } from '@/features/catalog/filters'
import { localiseOr } from '@/features/catalog/localise'
import { asLocale } from '@/features/catalog/page-meta'
import { Link } from '@/i18n/navigation'

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<RawParams> }

const SORTS: readonly Sort[] = ['relevance', 'newest', 'price_asc', 'price_desc', 'title']

/** Search results are never indexed; the robots rules also disallow them. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Search' })
  return { title: t('title'), robots: { index: false, follow: true } }
}

export default async function SearchPage({ params, searchParams }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const [t, raw] = await Promise.all([getTranslations('Search'), searchParams])
  const filters = parseFilters(raw, { sorts: SORTS, defaultSort: 'relevance' })
  const q = filters.q

  // Matching categories come from the search endpoint; the paged product list from /products.
  const categories = q ? await searchStore(q, 6) : null
  const matches = categories?.ok ? categories.data.categories : []

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">{q ? t('resultsFor', { q }) : t('title')}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <SearchForm id="page-search" defaultValue={q} className="mt-6 max-w-xl" />
      {q ? (
        <>
          {matches.length > 0 ? (
            <section aria-labelledby="search-categories" className="mt-6">
              <h2 id="search-categories" className="text-lg font-bold">
                {t('categories')}
              </h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {matches.map((c) => {
                  const name = localiseOr(c.translations, locale, 'name', c.name)
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/category/${c.slug}`}
                        lang={name.lang}
                        className={`${buttonVariants({ variant: 'outline' })} no-underline`}
                      >
                        {name.text}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="search-products" className="mt-8">
            <h2 id="search-products" className="sr-only">
              {t('products')}
            </h2>
            <ProductListing
              locale={locale}
              path="/search"
              filters={filters}
              sorts={SORTS}
              defaultSort="relevance"
              keep={{ q }}
              empty={{ title: t('emptyTitle', { q }), body: t('emptyBody') }}
            />
          </section>
        </>
      ) : (
        <p className="mt-6 text-muted-foreground">{t('prompt')}</p>
      )}
    </div>
  )
}
