'use client'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { staff } from './client'
import { useKey } from './hooks'
import { dayEnd, dayStart, type OrderFilters } from './order-logic'
import type {
  CategoryNode,
  CollectionRow,
  CouponRow,
  CustomerDetail,
  CustomerRow,
  OrderDetail,
  OrderEvent,
  OrderRow,
  Page,
  ProductDetail,
  ProductRow,
  ShippingZone,
} from './types'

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

export function useOrders(filters: OrderFilters) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('orders', 'list', filters),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<OrderRow>>(
        'orders',
        {
          limit: PAGE,
          cursor: pageParam,
          q: filters.q.trim(),
          status: filters.status,
          paymentStatus: filters.paymentStatus,
          confirmationStatus: filters.confirmationStatus,
          paymentMethod: filters.paymentMethod,
          source: filters.source,
          createdFrom: dayStart(filters.from),
          createdTo: dayEnd(filters.to),
        },
        signal,
      ),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function useOrder(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('orders', 'detail', id),
    queryFn: async () => (await staff.get<{ data: OrderDetail }>(`orders/${id}`)).data,
    staleTime: 10_000,
  })
}

export function useOrderEvents(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('orders', 'events', id),
    queryFn: async () => (await staff.get<{ data: OrderEvent[] }>(`orders/${id}/events`)).data,
    staleTime: 10_000,
  })
}

export const CUSTOMER_FILTER_KEYS = ['q', 'status'] as const
export type CustomerFilters = Record<(typeof CUSTOMER_FILTER_KEYS)[number], string>

export function useCustomers(filters: CustomerFilters) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('customers', 'list', filters),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<CustomerRow>>(
        'customers',
        { limit: PAGE, cursor: pageParam, q: filters.q.trim(), status: filters.status },
        signal,
      ),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function useCustomer(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('customers', 'detail', id),
    queryFn: async () => (await staff.get<{ data: CustomerDetail }>(`customers/${id}`)).data,
  })
}

export function useCustomerOrders(id: string) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('customers', 'orders', id),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<OrderRow>>(`customers/${id}/orders`, { limit: 10, cursor: pageParam }, signal),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export const COUPON_FILTER_KEYS = ['q', 'status'] as const
export type CouponFilters = Record<(typeof COUPON_FILTER_KEYS)[number], string>

export function useCoupons(filters: CouponFilters) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('coupons', 'list', filters),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<CouponRow>>(
        'coupons',
        { limit: PAGE, cursor: pageParam, q: filters.q.trim(), status: filters.status },
        signal,
      ),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function useCoupon(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('coupons', 'detail', id),
    queryFn: async () => (await staff.get<{ data: CouponRow }>(`coupons/${id}`)).data,
  })
}

/** Shipping zones with their rates, for the manual order. Needs `shipping:read`. */
export function useShippingZones(enabled: boolean) {
  const key = useKey()
  return useQuery({
    queryKey: key('shipping', 'zones'),
    enabled,
    queryFn: async () => (await staff.get<{ data: ShippingZone[] }>('shipping-zones')).data,
    staleTime: 5 * 60_000,
  })
}
