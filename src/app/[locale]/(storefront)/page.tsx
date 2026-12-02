import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { ProductGrid } from '@/components/storefront/product-card'
import { StoreImage } from '@/components/storefront/store-image'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { buttonVariants } from '@/components/ui/button'
import { getCategories, getCollection, getStoreInfo, listProducts } from '@/features/catalog/api'
import { HOME_COLLECTIONS, NEW_ARRIVALS_COUNT } from '@/features/catalog/config'
import { localise, localiseOr } from '@/features/catalog/localise'
import { buildNav } from '@/features/catalog/nav'
import { asLocale } from '@/features/catalog/page-meta'
import { alternatesFor, socialMetadata } from '@/features/catalog/seo'
import { Link } from '@/i18n/navigation'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const [t, info] = await Promise.all([
    getTranslations({ locale, namespace: 'Meta' }),
    getStoreInfo(),
  ])
  const data = info.ok ? info.data : null
  // The API has no translated SEO fields (API feedback 21), so Bengali uses this site's own text.
  const title = (locale === 'en' && data?.seo?.title) || t('title')
  const description = (locale === 'en' && data?.seo?.description) || t('description')
  return {
    title: { absolute: title },
    description,
    alternates: alternatesFor(locale, '/'),
    ...socialMetadata({
      locale,
      path: '/',
      title,
      description,
      siteName: data?.name ?? 'Mati & Moni',
      image: data?.og ?? data?.banner ?? null,
    }),
  }
}

export default async function HomePage({ params }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)

  const [t, infoResult, categoriesResult, newest, ...collections] = await Promise.all([
    getTranslations('Home'),
    getStoreInfo(),
    getCategories(),
    listProducts({ sort: 'newest', limit: NEW_ARRIVALS_COUNT }),
    ...HOME_COLLECTIONS.map((c) => getCollection(c.slug)),
  ])
  if (!infoResult.ok) return <CatalogErrorScreen error={infoResult.error} />

  const info = infoResult.data
  const tagline = localise(info.translations, locale, 'tagline', info.tagline)
  const description = localise(info.translations, locale, 'description', info.description)
  const topCategories = categoriesResult.ok ? buildNav(categoriesResult.data, locale) : []
  // A collection that does not exist (or cannot load) is left out without a word.
  const shown = HOME_COLLECTIONS.flatMap((config, i) => {
    const result = collections[i]
    return result?.ok && result.data.products.data.length > 0
      ? [{ config, collection: result.data }]
      : []
  })

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10">
        {info.banner ? (
          <StoreImage
            image={info.banner}
            alt=""
            priority
            sizes="(min-width: 1152px) 1104px, 100vw"
            className="aspect-[8/3] w-full rounded-lg object-cover"
          />
        ) : null}
        <h1
          className="mt-6 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl"
          lang={tagline?.lang}
        >
          {tagline?.text ?? info.name}
        </h1>
        {description ? (
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground" lang={description.lang}>
            {description.text}
          </p>
        ) : null}
        <Link href="/shop" className={`${buttonVariants({ size: 'lg' })} mt-6 no-underline`}>
          {t('shopAll')}
        </Link>
      </section>

      {topCategories.length > 0 ? (
        <section aria-labelledby="home-categories" className="mx-auto mt-12 max-w-6xl px-4 sm:px-6">
          <h2 id="home-categories" className="text-2xl font-bold">
            {t('shopByCategory')}
          </h2>
          <div className="stitch mt-3 w-24" aria-hidden="true" />
          <ul className="mt-5 flex flex-wrap gap-3">
            {topCategories.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/category/${c.slug}`}
                  lang={c.lang}
                  className={`${buttonVariants({ variant: 'outline', size: 'lg' })} no-underline`}
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {shown.map(({ config, collection }, index) => {
        const title = localiseOr(collection.translations, locale, 'title', collection.title)
        const blurb = localise(
          collection.translations,
          locale,
          'description',
          collection.description,
        )
        return (
          <section
            key={config.slug}
            aria-labelledby={`home-${config.slug}`}
            className="mx-auto mt-14 max-w-6xl px-4 sm:px-6"
          >
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
              <div>
                <h2 id={`home-${config.slug}`} className="text-2xl font-bold" lang={title.lang}>
                  {title.text}
                </h2>
                {blurb ? (
                  <p className="mt-1 text-muted-foreground" lang={blurb.lang}>
                    {blurb.text}
                  </p>
                ) : null}
              </div>
              <Link
                href={`/collection/${config.slug}`}
                className="inline-flex min-h-11 items-center font-semibold underline"
              >
                {t('viewAll')}
                <span className="sr-only"> {title.text}</span>
              </Link>
            </div>
            <div className="stitch mt-3 w-24" aria-hidden="true" />
            <div className="mt-6">
              <ProductGrid
                products={collection.products.data.slice(0, config.count)}
                eagerCount={index === 0 ? 4 : 0}
              />
            </div>
          </section>
        )
      })}

      {newest.ok && newest.data.data.length > 0 ? (
        <section aria-labelledby="home-new" className="mx-auto mt-14 max-w-6xl px-4 pb-14 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <h2 id="home-new" className="text-2xl font-bold">
              {t('newArrivals')}
            </h2>
            <Link
              href="/shop"
              className="inline-flex min-h-11 items-center font-semibold underline"
            >
              {t('viewAll')}
              <span className="sr-only"> {t('newArrivals')}</span>
            </Link>
          </div>
          <div className="stitch mt-3 w-24" aria-hidden="true" />
          <div className="mt-6">
            <ProductGrid products={newest.data.data} />
          </div>
        </section>
      ) : (
        <div className="pb-14" />
      )}
    </>
  )
}
