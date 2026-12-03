import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Breadcrumbs, type Crumb } from '@/components/storefront/breadcrumbs'
import { JsonLd } from '@/components/storefront/json-ld'
import { ProductGrid } from '@/components/storefront/product-card'
import { ProductPurchase, type PurchaseVariant } from '@/components/storefront/product-purchase'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { getProduct, getRelatedProducts, getStoreInfo } from '@/features/catalog/api'
import { largestUrl } from '@/features/catalog/image'
import { breadcrumbJsonLd, productJsonLd } from '@/features/catalog/jsonld'
import { localiseOr } from '@/features/catalog/localise'
import { asLocale, pageMetadata } from '@/features/catalog/page-meta'
import {
  htmlToText,
  sanitizeLocalisedBody,
  sanitizeStoreHtml,
  truncate,
} from '@/features/catalog/sanitize'
import { localePath } from '@/features/catalog/seo'
import type { ProductDetail } from '@/features/catalog/types'
import { initialVariant } from '@/features/catalog/variants'
import { publicEnv } from '@/lib/env/public'
import type { Locale } from '@/i18n/routing'

type Props = {
  params: Promise<{ locale: string; slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Title and description for the page's language, with the English fallback. */
function localisedProduct(p: ProductDetail, locale: Locale) {
  const title = localiseOr(p.translations, locale, 'title', p.title)
  const translated = locale !== 'en' ? p.translations?.[locale]?.description : undefined
  const descriptionHtml = translated?.trim()
    ? { html: sanitizeLocalisedBody(translated), lang: undefined }
    : {
        html: sanitizeStoreHtml(p.descriptionHtml),
        lang: locale === 'en' ? undefined : ('en' as const),
      }
  return { title, description: descriptionHtml }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) return {}
  const result = await getProduct(slug)
  if (!result.ok) return {}
  const p = result.data
  const { title, description } = localisedProduct(p, locale)
  return pageMetadata({
    locale,
    path: `/product/${slug}`,
    title: p.seo?.title ?? title.text,
    description: p.seo?.description ?? (truncate(htmlToText(description.html)) || undefined),
    image: p.images[0]?.image,
    type: 'website',
  })
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { locale: rawLocale, slug } = await params
  const locale = asLocale(rawLocale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const result = await getProduct(slug)
  if (!result.ok) return <CatalogErrorScreen error={result.error} />
  const p = result.data

  const [t, home, tc, rawParams, related, info] = await Promise.all([
    getTranslations('Product'),
    getTranslations('Common'),
    getTranslations('Catalog'),
    searchParams,
    getRelatedProducts(p.id, slug),
    getStoreInfo(),
  ])
  const requested =
    typeof rawParams.variant === 'string' ? rawParams.variant.slice(0, 64) : undefined
  const start = initialVariant(p.variants, requested)
  const { title, description } = localisedProduct(p, locale)

  const category = p.categories[0]
  const trail: Crumb[] = [
    { name: home('home'), href: '/' },
    { name: tc('shopTitle'), href: '/shop' },
    ...(category
      ? (() => {
          const crumb = localiseOr(category.translations, locale, 'name', category.name)
          return [{ name: crumb.text, href: `/category/${category.slug}`, lang: crumb.lang }]
        })()
      : []),
    { name: title.text, href: null, lang: title.lang },
  ]
  const site = publicEnv.siteUrl
  const urlOf = (href: string | null) =>
    href
      ? `${site}${localePath(locale, href === '/' ? '/' : href)}`
      : `${site}${localePath(locale, `/product/${slug}`)}`

  const images = p.images.map((entry) => ({
    id: entry.image.id,
    url: entry.image.url,
    alt: entry.image.alt ?? '',
    width: entry.image.width,
    height: entry.image.height,
    renditions: entry.image.renditions,
  }))
  const variants: PurchaseVariant[] = p.variants.map((v) => ({
    id: v.id,
    title: v.title,
    sku: v.sku,
    price: v.price,
    compareAtPrice: v.compareAtPrice,
    inStock: v.inStock,
    isDefault: v.isDefault,
    optionValueIds: v.optionValueIds,
    imageId: v.image?.id ?? null,
  }))
  const currency = info.ok ? info.data.currency : 'BDT'

  const productLd = productJsonLd({
    name: title.text,
    description: truncate(htmlToText(description.html), 500) || undefined,
    url: `${site}${localePath(locale, `/product/${slug}`)}`,
    images: p.images.map((i) => largestUrl(i.image)),
    sku: p.hasVariants ? undefined : (start?.sku ?? undefined),
    minPrice: p.minPrice,
    maxPrice: p.maxPrice,
    inStock: p.inStock,
    currency,
  })

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <JsonLd data={productLd} />
      <JsonLd data={breadcrumbJsonLd(trail.map((c) => ({ name: c.name, url: urlOf(c.href) })))} />
      <Breadcrumbs items={trail} />
      <div className="mt-4">
        <ProductPurchase
          images={images}
          options={p.options.map((o) => ({
            id: o.id,
            name: o.name,
            values: o.values.map((v) => ({ id: v.id, value: v.value })),
          }))}
          variants={variants}
          initialVariantId={start?.id ?? ''}
          productTitle={title.text}
          productId={p.id}
          title={
            <h1 className="text-3xl font-bold sm:text-4xl" lang={title.lang}>
              {title.text}
            </h1>
          }
          description={
            description.html ? (
              <section aria-labelledby="product-description" className="mt-8">
                <h2 id="product-description" className="text-xl font-bold">
                  {t('description')}
                </h2>
                <div
                  lang={description.lang}
                  className="prose-store mt-2"
                  dangerouslySetInnerHTML={{ __html: description.html }}
                />
              </section>
            ) : null
          }
        />
      </div>
      {related.ok && related.data.length > 0 ? (
        <section aria-labelledby="related" className="mt-16">
          <h2 id="related" className="text-2xl font-bold">
            {t('related')}
          </h2>
          <div className="stitch mt-3 w-24" aria-hidden="true" />
          <div className="mt-6">
            <ProductGrid products={related.data} />
          </div>
        </section>
      ) : null}
    </div>
  )
}
