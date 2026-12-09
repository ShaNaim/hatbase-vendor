'use client'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { staff } from './client'
import { useKey } from './hooks'
import type { Gateway, MediaRow, Page, PageRow, ShippingZone, StoreSettings } from './types'

/** The store's own settings: the one answer the store, branding and policies sections share. */
export function useStoreSettings() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'store'),
    queryFn: async () => (await staff.get<{ data: StoreSettings }>('store')).data,
  })
}

export function useMediaItem(id: string | null) {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'media', id),
    enabled: !!id,
    queryFn: async () => (await staff.get<{ data: MediaRow }>(`media/${id}`)).data,
  })
}

export function usePages() {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('settings', 'pages', 'list'),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<PageRow>>('pages', { limit: 20, cursor: pageParam }, signal),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function usePage(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'pages', 'detail', id),
    queryFn: async () => (await staff.get<{ data: PageRow }>(`pages/${id}`)).data,
  })
}

export function useShippingZones() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'shipping'),
    queryFn: async () => (await staff.get<{ data: ShippingZone[] }>('shipping-zones')).data,
  })
}

export function useGateways() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'gateways'),
    queryFn: async () => (await staff.get<{ data: Gateway[] }>('payments/gateways')).data,
  })
}
