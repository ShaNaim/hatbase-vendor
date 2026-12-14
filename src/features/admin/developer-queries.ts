'use client'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { staff } from './client'
import { useKey } from './hooks'
import type {
  ApiKey,
  AuditEntry,
  Delivery,
  DeliveryDetail,
  LiveMode,
  MessageRow,
  Onboarding,
  Page,
  Webhook,
  WebhookEvent,
} from './types'

export function useApiKeys() {
  const key = useKey()
  return useQuery({
    queryKey: key('developers', 'keys'),
    queryFn: async () => (await staff.get<Page<ApiKey>>('api-keys', { limit: 100 })).data,
  })
}

export function useWebhookEvents() {
  const key = useKey()
  return useQuery({
    queryKey: key('developers', 'events'),
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (await staff.get<Page<WebhookEvent>>('webhook-events', { limit: 100 })).data,
  })
}

export function useWebhooks() {
  const key = useKey()
  return useQuery({
    queryKey: key('developers', 'webhooks', 'list'),
    queryFn: async () => (await staff.get<Page<Webhook>>('webhooks', { limit: 100 })).data,
  })
}

export function useWebhook(id: string) {
  const key = useKey()
  return useQuery({
    queryKey: key('developers', 'webhooks', 'detail', id),
    queryFn: async () => (await staff.get<{ data: Webhook }>(`webhooks/${id}`)).data,
  })
}

export function useDeliveries(id: string, filters: { status: string; event: string }) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('developers', 'webhooks', 'deliveries', id, filters),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<Delivery>>(
        `webhooks/${id}/deliveries`,
        { limit: 20, cursor: pageParam, status: filters.status, event: filters.event },
        signal,
      ),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
    // A delivery that is still waiting is checked again, so a test ping shows its result.
    refetchInterval: (query) =>
      query.state.data?.pages.some((p) => p.data.some((d) => d.status === 'pending'))
        ? 4000
        : false,
  })
}

export function useDelivery(id: string | null) {
  const key = useKey()
  return useQuery({
    queryKey: key('developers', 'webhooks', 'delivery', id),
    enabled: !!id,
    queryFn: async () =>
      (await staff.get<{ data: DeliveryDetail }>(`webhook-deliveries/${id}`)).data,
  })
}

export type MessageFilters = {
  channel: string
  status: string
  direction: string
  eventKey: string
  q: string
  from: string
  to: string
}

export function useMessages(filters: MessageFilters) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('developers', 'messages', 'list', filters),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<MessageRow>>('messages', { limit: 25, cursor: pageParam, ...filters }, signal),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function useMessage(id: string | null) {
  const key = useKey()
  return useQuery({
    queryKey: key('developers', 'messages', 'detail', id),
    enabled: !!id,
    queryFn: async () => (await staff.get<{ data: MessageRow }>(`messages/${id}`)).data,
  })
}

export type AuditFilters = {
  actorType: string
  action: string
  targetType: string
  targetId: string
  env: string
  from: string
  to: string
}

export function useAuditLogs(filters: AuditFilters) {
  const key = useKey()
  return useInfiniteQuery({
    queryKey: key('developers', 'audit', filters),
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) =>
      staff.get<Page<AuditEntry>>(
        'audit-logs',
        { limit: 25, cursor: pageParam, ...filters },
        signal,
      ),
    getNextPageParam: (last) => (last.pageInfo.hasMore ? last.pageInfo.nextCursor : undefined),
  })
}

export function useOnboarding(enabled = true) {
  const key = useKey()
  return useQuery({
    queryKey: key('onboarding'),
    enabled,
    queryFn: async () => (await staff.get<{ data: Onboarding }>('onboarding')).data,
  })
}

export function useLiveMode(enabled = true) {
  const key = useKey()
  return useQuery({
    queryKey: key('live-mode'),
    enabled,
    queryFn: async () => (await staff.get<{ data: LiveMode }>('live-mode')).data,
  })
}
