'use client'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { staff } from './client'
import { useKey } from './hooks'
import type {
  AddonCatalogue,
  BillingPlan,
  InvoiceDetail,
  InvoiceRow,
  Page,
  SubscriptionAnswer,
} from './types'

export function useSubscription(enabled = true) {
  const key = useKey()
  return useQuery({
    queryKey: key('billing', 'subscription'),
    enabled,
    queryFn: async () =>
      (await staff.get<{ data: SubscriptionAnswer }>('billing/subscription')).data,
  })
}

export function usePlans(enabled = true) {
  const key = useKey()
  return useQuery({
    queryKey: key('billing', 'plans'),
    enabled,
    queryFn: async () => (await staff.get<{ data: BillingPlan[] }>('billing/plans')).data,
  })
}

export function useAddons(enabled = true) {
  const key = useKey()
  return useQuery({
    queryKey: key('billing', 'addons'),
    enabled,
    queryFn: async () => (await staff.get<{ data: AddonCatalogue }>('billing/addons')).data,
  })
}

export function useInvoices(enabled = true) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('billing', 'invoices', 'list'),
    enabled,
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<InvoiceRow>>('billing/invoices', { limit: 12, cursor: pageParam }, signal),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function useInvoice(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('billing', 'invoices', 'detail', id),
    queryFn: async () => (await staff.get<{ data: InvoiceDetail }>(`billing/invoices/${id}`)).data,
  })
}
