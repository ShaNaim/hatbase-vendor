'use client'

import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCartContext } from '@/features/cart/provider'
import type { AccountApi } from './api'

export const WISHLIST_IDS_KEY = ['account', 'wishlist-ids'] as const
export const WISHLIST_KEY = ['account', 'wishlist'] as const

/** The API allows 200 items and gives no "is it in there?" call, so the ids come from the list itself (API_FEEDBACK 44). */
export async function loadWishlistIds(api: Pick<AccountApi, 'wishlist'>): Promise<string[]> {
  const ids: string[] = []
  let cursor: string | undefined
  for (let page = 0; page < 6; page++) {
    const result = await api.wishlist(cursor)
    for (const item of result.data) ids.push(item.productId)
    if (!result.pageInfo.hasMore || !result.pageInfo.nextCursor) break
    cursor = result.pageInfo.nextCursor
  }
  return ids
}

/**
 * The wishlist for hearts: nothing is asked until a signed-in shopper's page shows a heart,
 * and every heart on the page shares one request.
 */
export function useWishlist() {
  const ctx = useCartContext()
  const queryClient = useQueryClient()
  const enabled = Boolean(ctx?.features.wishlist && ctx.signedIn)
  const query = useQuery({
    queryKey: WISHLIST_IDS_KEY,
    queryFn: () => loadWishlistIds((ctx as NonNullable<typeof ctx>).accountApi),
    enabled,
    retry: false,
    staleTime: 60_000,
  })
  const has = useCallback(
    (productId: string) => query.data?.includes(productId) ?? false,
    [query.data],
  )

  /** Adds or removes; the heart changes at once and goes back if the API says no. */
  const toggle = useCallback(
    async (productId: string) => {
      if (!ctx) return
      const before = queryClient.getQueryData<string[]>(WISHLIST_IDS_KEY) ?? []
      const adding = !before.includes(productId)
      queryClient.setQueryData<string[]>(
        WISHLIST_IDS_KEY,
        adding ? [productId, ...before] : before.filter((id) => id !== productId),
      )
      try {
        if (adding) await ctx.accountApi.addToWishlist(productId)
        else await ctx.accountApi.removeFromWishlist(productId)
        void queryClient.invalidateQueries({ queryKey: WISHLIST_KEY })
      } catch (error) {
        queryClient.setQueryData(WISHLIST_IDS_KEY, before)
        throw error
      }
    },
    [ctx, queryClient],
  )
  return {
    enabled: Boolean(ctx?.features.wishlist),
    signedIn: Boolean(ctx?.signedIn),
    has,
    toggle,
    ready: query.isSuccess,
  }
}
