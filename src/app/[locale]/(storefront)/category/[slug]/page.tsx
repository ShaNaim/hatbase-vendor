import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Breadcrumbs, type Crumb } from '@/components/storefront/breadcrumbs'
import { JsonLd } from '@/components/storefront/json-ld'
import { ProductListing } from '@/components/storefront/product-listing'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { buttonVariants } from '@/components/ui/button'
import { getCategory } from '@/features/catalog/api'
import { isFiltered, parseFilters, type RawParams, type Sort } from '@/features/catalog/filters'
import { breadcrumbJsonLd } from '@/features/catalog/jsonld'
import { localise, localiseOr } from '@/features/catalog/localise'
import { asLocale, pageMetadata } from '@/features/catalog/page-meta'
import { htmlToText, truncate } from '@/features/catalog/sanitize'
import { localePath } from '@/features/catalog/seo'
import { Link } from '@/i18n/navigation'
import { publicEnv } from '@/lib/env/public'

type Props = {
  params: Promise<{ locale: string; slug: string }>
  searchParams: Promise<RawParams>
}

const SORTS: readonly Sort[] = ['newest', 'price_asc', 'price_desc', 'title']

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) return {}
  const result = await getCategory(slug)
  if (!result.ok) return {}
  const c = result.data
  const name = localiseOr(c.translations, locale, 'name', c.name).text
  const description = localise(c.translations, locale, 'description', c.description)?.text
  const filters = parseFilters(await searchParams, { sorts: SORTS, defaultSort: 'newest' })
  return pageMetadata({
    locale,
    path: `/category/${slug}`,
    title: c.seo?.title ?? name,
    description:
      c.seo?.description ?? (description ? truncate(htmlToText(description)) : undefined),
    image: c.image,
    noindex: isFiltered(filters),
  })
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const result = await getCategory(slug)
  if (!result.ok) return <CatalogErrorScreen error={result.error} />

  const c = result.data
  const [t, home, raw] = await Promise.all([
    getTranslations('Catalog'),
    getTranslations('Common'),
    searchParams,
  ])
  const filters = parseFilters(raw, { sorts: SORTS, defaultSort: 'newest' })
  const name = localiseOr(c.translations, locale, 'name', c.name)
  const description = localise(c.translations, locale, 'description', c.description)

  const trail: Crumb[] = [
    { name: home('home'), href: '/' },
    { name: t('shopTitle'), href: '/shop' },
    ...c.breadcrumb.map((b) => {
      const crumb = localiseOr(b.translations, locale, 'name', b.name)
      return { name: crumb.text, href: `/category/${b.slug}`, lang: crumb.lang }
    }),
    { name: name.text, href: null, lang: name.lang },
  ]
  const site = publicEnv.siteUrl
  const ld = breadcrumbJsonLd(
    trail.map((crumb, i) => ({
      name: crumb.name,
      url: `${site}${i === 0 ? localePath(locale, '/') : localePath(locale, crumb.href ?? `/category/${slug}`)}`,
    })),
  )

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <JsonLd data={ld} />
      <Breadcrumbs items={trail} />
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl" lang={name.lang}>
        {name.text}
      </h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      {description ? (
        <p className="mt-3 max-w-2xl text-muted-foreground" lang={description.lang}>
          {description.text}
        </p>
      ) : null}
      {c.children.length > 0 ? (
        <nav aria-label={t('subcategories', { name: name.text })} className="mt-4">
          <ul className="flex flex-wrap gap-2">
            {c.children.map((child) => {
              const childName = localiseOr(child.translations, locale, 'name', child.name)
              return (
                <li key={child.slug}>
                  <Link
                    href={`/category/${child.slug}`}
                    lang={childName.lang}
                    className={`${buttonVariants({ variant: 'outline' })} no-underline`}
                  >
                    {childName.text}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      ) : null}
      <div className="mt-6">
        <ProductListing
          locale={locale}
          path={`/category/${slug}`}
          filters={filters}
          sorts={SORTS}
          defaultSort="newest"
          fixed={{ category: slug }}
        />
      </div>
    </div>
  )
}
