'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import { useLocale, useTranslations } from 'next-intl'
import { useErrorText } from '@/components/commerce/use-error-text'
import { StatusBadge } from '@/components/orders/order-parts'
import { Button, buttonVariants } from '@/components/ui/button'
import { useAccount } from '@/features/account/use-account'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { formatBdt, formatDateTime, localiseDigits } from '@/lib/format'

/** My orders: newest first, "show more" follows the API's cursor. */
export function OrdersView() {
  const t = useTranslations('Account')
  const locale = useLocale() as Locale
  const errors = useErrorText()
  const account = useAccount()
  const query = useInfiniteQuery({
    queryKey: ['account', 'orders'],
    queryFn: ({ pageParam }) =>
      (account as NonNullable<typeof account>).accountApi.orders(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.pageInfo.hasMore ? (last.pageInfo.nextCursor ?? undefined) : undefined,
    enabled: Boolean(account),
    retry: false,
  })
  if (!account) return null
  const rows = query.data?.pages.flatMap((p) => p.data) ?? []

  return (
    <div className="grid max-w-3xl gap-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">{t('ordersTitle')}</h1>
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
      ) : rows.length === 0 ? (
        <div className="grid gap-4">
          <p>{t('ordersEmpty')}</p>
          <Link href="/shop" className={`${buttonVariants({ size: 'lg' })} w-fit no-underline`}>
            {t('ordersShop')}
          </Link>
        </div>
      ) : (
        <>
          <ul className="grid gap-3">
            {rows.map((o) => (
              <li key={o.id} className="kantha-card">
                <div className="relative flex flex-wrap items-center justify-between gap-3">
                  <div className="grid gap-1">
                    <p className="text-lg font-bold">
                      {t('orderNumber', { number: localiseDigits(String(o.number), locale) })}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatDateTime(o.placedAt, locale)} ·{' '}
                      {t('orderItems', { count: o.itemCount })}
                    </p>
                    <p className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={o.status} />
                      <span className="font-semibold">{formatBdt(o.grandTotal, locale)}</span>
                    </p>
                  </div>
                  <Link
                    href={`/account/orders/${o.id}`}
                    className={`${buttonVariants({ variant: 'outline' })} no-underline`}
                  >
                    {t('viewOrder')}
                    <span className="sr-only">
                      {' '}
                      {t('orderNumber', { number: localiseDigits(String(o.number), locale) })}
                    </span>
                  </Link>
                </div>
              </li>
            ))}
          </ul>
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
