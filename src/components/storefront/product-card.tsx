import { useLocale, useTranslations } from 'next-intl'
import { localiseOr } from '@/features/catalog/localise'
import type { ProductSummary } from '@/features/catalog/types'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { WishlistHeart } from '@/components/account/wishlist-heart'
import { PriceText } from './price-text'
import { StoreImage } from './store-image'

/** Card sizes: 2 columns on a phone, up to 4 on a desktop. */
const CARD_SIZES = '(min-width: 1024px) 280px, (min-width: 640px) 33vw, 50vw'

export function ProductCard({
  product,
  priority = false,
  headingLevel = 'h3',
}: {
  product: ProductSummary
  priority?: boolean
  /** h2 when the grid follows the page's h1 directly, h3 when it sits under an h2. */
  headingLevel?: 'h2' | 'h3'
}) {
  const Heading = headingLevel
  const t = useTranslations('Catalog')
  const locale = useLocale() as Locale
  const title = localiseOr(product.translations, locale, 'title', product.title)
  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-surface">
        {product.image ? (
          <StoreImage
            image={product.image}
            alt=""
            sizes={CARD_SIZES}
            priority={priority}
            className="size-full object-cover transition-transform group-hover:scale-105"
          />
        ) : null}
        <WishlistHeart productId={product.id} title={title.text} className="absolute end-2 top-2" />
        {product.inStock ? null : (
          <span className="absolute start-2 top-2 rounded-md bg-foreground px-2 py-0.5 text-sm font-semibold text-background">
            {t('soldOut')}
          </span>
        )}
      </div>
      <Heading className="mt-2 font-semibold leading-snug">
        <Link
          href={`/product/${product.slug}`}
          lang={title.lang}
          className="no-underline after:absolute after:inset-0 hover:text-primary"
        >
          {title.text}
        </Link>
      </Heading>
      <PriceText
        minPrice={product.minPrice}
        maxPrice={product.maxPrice}
        compareAtPrice={product.compareAtPrice}
        className="mt-0.5"
      />
    </article>
  )
}

export function ProductGrid({
  products,
  label,
  eagerCount = 0,
  headingLevel = 'h3',
}: {
  products: readonly ProductSummary[]
  label?: string
  /** How many of the first cards load their image at once. */
  eagerCount?: number
  headingLevel?: 'h2' | 'h3'
}) {
  return (
    <ul
      aria-label={label}
      className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4"
    >
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard product={p} priority={i < eagerCount} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  )
}
