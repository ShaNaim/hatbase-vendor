import { getTranslations } from 'next-intl/server'
import { listProducts } from '@/features/catalog/api'
import { PRODUCTS_PER_PAGE } from '@/features/catalog/config'
import {
  hrefWith,
  serialiseFilters,
  toApiQuery,
  type ListFilters,
  type Sort,
} from '@/features/catalog/filters'
import type { Locale } from '@/i18n/routing'
import { buttonVariants } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { Pagination } from './pagination'
import { ProductGrid } from './product-card'
import { ProductFilters } from './product-filters'
import { CatalogErrorScreen } from './status-screen'

type Props = {
  locale: Locale
  /** Path without locale: `/shop`, `/category/clay`. */
  path: string
  filters: ListFilters
  sorts: readonly Sort[]
  defaultSort: Sort
  /** Fixed by the page: the category or collection being listed. */
  fixed?: { collection?: string; category?: string }
  /** Offer a category select (the shop and search pages). */
  categories?: { slug: string; name: string; lang: 'en' | undefined }[]
  /** Hidden form fields to carry along, such as `q`. */
  keep?: Record<string, string>
  /** Wording for the empty state when the page has its own (search). */
  empty?: { title: string; body: string }
}

/** Filters, the product grid and the next-page link for one list page. */
export async function ProductListing({
  locale,
  path,
  filters,
  sorts,
  defaultSort,
  fixed,
  categories,
  keep,
  empty,
}: Props) {
  const t = await getTranslations('Catalog')
  const base = { defaultSort, limit: PRODUCTS_PER_PAGE, ...fixed }

  let result = await listProducts(toApiQuery(filters, base))
  // A stale or tampered cursor is ignored: show the first page instead of failing.
  if (!result.ok && result.error.kind === 'bad_request' && filters.cursor) {
    result = await listProducts(toApiQuery({ ...filters, cursor: undefined }, base))
  }
  if (!result.ok) return <CatalogErrorScreen error={result.error} heading="h2" />

  const { data: products, pageInfo } = result.data
  const withoutCursor = { ...filters, cursor: undefined }
  const baseQuery = serialiseFilters(withoutCursor, defaultSort)
  const nextHref =
    pageInfo.hasMore && pageInfo.nextCursor
      ? hrefWith(path, serialiseFilters({ ...filters, cursor: pageInfo.nextCursor }, defaultSort))
      : null
  const startHref = filters.cursor ? hrefWith(path, baseQuery) : null
  const hasFilters = Boolean(baseQuery.replace(/(^|&)q=[^&]*/, ''))

  return (
    <div>
      <ProductFilters
        action={path}
        actionUrl={`/${locale}${path}`}
        filters={filters}
        sorts={sorts}
        defaultSort={defaultSort}
        categories={categories}
        keep={keep}
      />
      <div className="mt-8">
        {products.length > 0 ? (
          <ProductGrid
            products={products}
            label={t('productList')}
            eagerCount={4}
            headingLevel="h2"
          />
        ) : (
          <div className="kantha-card max-w-xl" role="status">
            <div className="relative">
              <h2 className="text-xl font-bold">{empty?.title ?? t('emptyTitle')}</h2>
              <p className="mt-1 text-muted-foreground">{empty?.body ?? t('emptyBody')}</p>
              {hasFilters || startHref ? (
                <Link
                  href={path + (keep?.q ? `?q=${encodeURIComponent(keep.q)}` : '')}
                  className={`${buttonVariants({ variant: 'outline' })} mt-4 no-underline`}
                >
                  {t('clear')}
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </div>
      <Pagination nextHref={nextHref} startHref={startHref} />
    </div>
  )
}
