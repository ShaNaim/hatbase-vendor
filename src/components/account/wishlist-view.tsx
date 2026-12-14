'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'
import { useErrorText } from '@/components/commerce/use-error-text'
import { ProductGrid } from '@/components/storefront/product-card'
import { Button, buttonVariants } from '@/components/ui/button'
import { WISHLIST_KEY } from '@/features/account/wishlist'
import { useAccount } from '@/features/account/use-account'
import type { ProductSummary } from '@/features/catalog/types'
import { Link } from '@/i18n/navigation'

/** The saved products, with the same cards as the shop (the heart on each one removes it). */
export function WishlistView() {
  const t = useTranslations('Account')
  const errors = useErrorText()
  const account = useAccount()
  const query = useInfiniteQuery({
    queryKey: WISHLIST_KEY,
    queryFn: ({ pageParam }) =>
      (account as NonNullable<typeof account>).accountApi.wishlist(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.pageInfo.hasMore ? (last.pageInfo.nextCursor ?? undefined) : undefined,
    enabled: Boolean(account),
    retry: false,
  })
  if (!account) return null
  const products = (query.data?.pages.flatMap((p) => p.data) ?? []).map(
    (i) => i.product as unknown as ProductSummary,
  )
  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">{t('wishlistTitle')}</h1>
        <div className="stitch mt-3 w-24" aria-hidden="true" />
      </header>
      {query.isError ? (
        <div role="alert" className="grid gap-3">
          <p className="font-semibold text-destructive">{errors.of(query.error)}</p>
          <Button type="button" className="w-fit" onClick={() => void query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : query.isPending ? (
        <p role="status" aria-busy="true" className="text-muted-foreground">
          {t('loading')}
        </p>
      ) : products.length === 0 ? (
        <div className="grid gap-4">
          <p>{t('wishlistEmpty')}</p>
          <Link href="/shop" className={`${buttonVariants({ size: 'lg' })} w-fit no-underline`}>
            {t('wishlistShop')}
          </Link>
        </div>
      ) : (
        <>
          <ProductGrid products={products} label={t('wishlistTitle')} headingLevel="h2" />
          {query.hasNextPage ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-fit"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? t('loadingMore') : t('loadMore')}
            </Button>
          ) : null}
        </>
      )}
    </div>
  )
}
