'use client'

import { useQuery } from '@tanstack/react-query'
import { staff } from './client'
import { useKey } from './hooks'
import type { MediaRow, StoreSettings } from './types'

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
