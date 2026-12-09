'use client'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { staff } from './client'
import { useKey } from './hooks'
import type { CategoryNode, CollectionRow, Page, ProductDetail, ProductRow } from './types'

export const PRODUCT_FILTER_KEYS = ['q', 'status', 'categoryId', 'lowStock'] as const
export type ProductFilters = Record<(typeof PRODUCT_FILTER_KEYS)[number], string>

const PAGE = 20

/** A cursor-paged list: pages are fetched one at a time with "Load more", never all at once. */
export function useProducts(filters: ProductFilters) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('products', 'list', filters),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<ProductRow>>(
        'products',
        {
          limit: PAGE,
          cursor: pageParam,
          q: filters.q.trim(),
          status: filters.status,
          categoryId: filters.categoryId,
          lowStock: filters.lowStock === 'true' ? 'true' : '',
        },
        signal,
      ),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function useProduct(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('products', 'detail', id),
    queryFn: async () => (await staff.get<{ data: ProductDetail }>(`products/${id}`)).data,
  })
}

export function useCategoryTree() {
  const key = useKey()
  return useQuery({
    queryKey: key('categories', 'tree'),
    queryFn: async () =>
      (await staff.get<{ data: CategoryNode[] }>('categories', { tree: 'true' })).data,
  })
}

export function useCollections() {
  const key = useKey()
  return useQuery({
    queryKey: key('collections', 'all'),
    queryFn: async () => {
      const rows: CollectionRow[] = []
      let cursor = ''
      for (let i = 0; i < 10; i++) {
        const page = await staff.get<Page<CollectionRow>>('collections', { limit: 100, cursor })
        rows.push(...page.data)
        if (!page.pageInfo.hasMore || !page.pageInfo.nextCursor) break
        cursor = page.pageInfo.nextCursor
      }
      return rows
    },
  })
}
