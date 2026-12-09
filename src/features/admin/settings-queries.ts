'use client'

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { staff } from './client'
import { useKey } from './hooks'
import { HaatbaseError } from '@/lib/haatbase/errors'
import type {
  EmailSettings,
  EmailTemplate,
  Gateway,
  MediaRow,
  NotificationSetting,
  Page,
  PageRow,
  RoleRow,
  ShippingZone,
  StaffMember,
  StoreSettings,
  TestRecipient,
  WhatsappAccount,
  WhatsappTemplate,
} from './types'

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

export function useNotificationSettings() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'notifications'),
    queryFn: async () =>
      (await staff.get<{ data: NotificationSetting[] }>('notifications/settings')).data,
  })
}

export function useEmailSettings() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'email'),
    queryFn: async () => (await staff.get<{ data: EmailSettings }>('email/settings')).data,
  })
}

export function useEmailTemplates(enabled: boolean) {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'email-templates'),
    enabled,
    queryFn: async () => (await staff.get<{ data: EmailTemplate[] }>('email/templates')).data,
  })
}

/** The own WhatsApp number. A 404 means the store uses the platform's number: that is an answer, not an error. */
export function useWhatsappAccount() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'whatsapp-account'),
    queryFn: async (): Promise<WhatsappAccount | null> => {
      try {
        return (await staff.get<{ data: WhatsappAccount }>('whatsapp/account')).data
      } catch (error) {
        if (error instanceof HaatbaseError && error.code === 'WHATSAPP_ACCOUNT_NOT_FOUND')
          return null
        throw error
      }
    },
  })
}

export function useWhatsappTemplates() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'whatsapp-templates'),
    queryFn: async () => (await staff.get<{ data: WhatsappTemplate[] }>('whatsapp/templates')).data,
  })
}

export function useTestRecipients() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'test-recipients'),
    queryFn: async () =>
      (await staff.get<{ data: TestRecipient[] }>('notifications/test-recipients')).data,
  })
}

export function useStaffMembers() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'staff'),
    queryFn: async () => (await staff.get<{ data: StaffMember[] }>('staff')).data,
  })
}

export function useRoles() {
  const key = useKey()
  return useQuery({
    queryKey: key('settings', 'roles'),
    queryFn: async () => (await staff.get<{ data: RoleRow[] }>('roles')).data,
  })
}
