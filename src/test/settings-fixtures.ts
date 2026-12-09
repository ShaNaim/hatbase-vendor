import { me } from './admin-utils'
import type { PageRow, StoreSettings } from '@/features/admin/types'

export const ALL_SETTINGS_PERMISSIONS = [
  'store:read',
  'store:write',
  'shipping:read',
  'shipping:write',
  'notifications:read',
  'notifications:write',
  'staff:read',
  'staff:write',
  'media:write',
  'orders:read',
]

/** `auth/me` with exactly these permissions (all settings ones by default). */
export const settingsMe = (permissions: string[] = ALL_SETTINGS_PERMISSIONS) => ({
  'GET /admin/api/auth/me': () => ({ body: { data: { ...me, permissions } } }),
})

export const storeSettings = (over: Partial<StoreSettings> = {}): StoreSettings => ({
  name: 'Mati & Moni',
  slug: 'mati-moni',
  currency: 'BDT',
  defaultLocale: 'en',
  supportedLocales: ['en', 'bn'],
  timezone: 'Asia/Dhaka',
  tagline: 'Clay and cloth',
  description: 'Handmade things.',
  logoMediaId: null,
  faviconMediaId: null,
  bannerMediaId: null,
  ogMediaId: null,
  contact: {
    email: 'hello@example.com',
    phone: '+8801712345678',
    whatsapp: null,
    address: 'Dhaka',
    mapsUrl: null,
  },
  businessHours: { mon: { open: '10:00', close: '20:00' }, sun: null },
  social: {
    facebook: null,
    instagram: 'https://instagram.com/x',
    tiktok: null,
    youtube: null,
    x: null,
  },
  policies: { returns: '<p>Returns</p>', shipping: null, privacy: null, terms: null },
  seo: { title: 'Mati & Moni', description: null },
  theme: { primaryColor: null, accentColor: null, removePlatformBranding: false },
  announcementBar: { enabled: true, text: 'Eid sale', url: null },
  maintenanceMode: false,
  tax: { rateBps: 0, inclusive: true },
  checkout: { codEnabled: true, codConfirmation: 'off', reservationExpiryMinutes: 15 },
  translations: { bn: { tagline: 'মাটি', 'policies.returns': '<p>ফেরত</p>' } },
  ...over,
})

export const PAGE_ID = '44444444-4444-4444-8444-444444444444'

export const pageRow = (over: Partial<PageRow> = {}): PageRow => ({
  id: PAGE_ID,
  slug: 'our-story',
  title: 'Our story',
  bodyHtml: '<p>Hello</p>',
  translations: {},
  status: 'published',
  seo: { title: null, description: null },
  sort: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  ...over,
})
