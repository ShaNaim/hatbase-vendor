import { me } from './admin-utils'
import type {
  EmailTemplate,
  NotificationSetting,
  PageRow,
  RoleRow,
  StaffMember,
  ShippingRateRow,
  ShippingZone,
  StoreSettings,
  TestRecipient,
} from '@/features/admin/types'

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

export const ZONE_ID = '55555555-5555-4555-8555-555555555555'
export const RATE_ID = '66666666-6666-4666-8666-666666666666'

export const rateRow = (over: Partial<ShippingRateRow> = {}): ShippingRateRow => ({
  id: RATE_ID,
  zoneId: ZONE_ID,
  name: 'Standard',
  type: 'flat',
  amount: 8000,
  minWeightG: null,
  maxWeightG: null,
  freeOverSubtotal: null,
  estimatedDaysMin: null,
  estimatedDaysMax: null,
  codAllowed: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over,
})

export const zoneRow = (over: Partial<ShippingZone> = {}): ShippingZone => ({
  id: ZONE_ID,
  name: 'Inside Dhaka',
  countries: ['BD'],
  regions: ['district:dhaka'],
  sort: 0,
  rates: [rateRow()],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over,
})

export const notificationSettings = (): NotificationSetting[] => [
  {
    eventKey: 'order.confirmed',
    channel: 'whatsapp',
    audience: 'customer',
    description: 'Order confirmed',
    enabled: false,
    variables: ['orderNumber'],
  },
  {
    eventKey: 'order.confirmed',
    channel: 'email',
    audience: 'customer',
    description: 'Order confirmed',
    enabled: true,
    variables: ['orderNumber'],
  },
  {
    eventKey: 'order.created',
    channel: 'email',
    audience: 'staff',
    description: 'New order',
    enabled: true,
    variables: ['orderNumber'],
  },
]

export const emailTemplate = (over: Partial<EmailTemplate> = {}): EmailTemplate => ({
  eventKey: 'order.confirmed',
  locale: 'en',
  subject: 'Order {{orderNumber}} confirmed',
  html: '<p>Thanks {{customerName}}</p>',
  text: 'Thanks {{customerName}}',
  overridden: false,
  variables: ['orderNumber', 'customerName'],
  itemVariables: ['title'],
  ...over,
})

export const recipient = (over: Partial<TestRecipient> = {}): TestRecipient => ({
  id: '77777777-7777-4777-8777-777777777777',
  channel: 'email',
  address: 'tester@example.com',
  verified: false,
  verifiedAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  ...over,
})
export const RECIPIENT_ID = '77777777-7777-4777-8777-777777777777'

export const memberRow = (over: Partial<StaffMember> = {}): StaffMember => ({
  id: '88888888-8888-4888-8888-888888888881',
  staffUserId: 'other',
  email: 'helper@example.com',
  name: 'Helper',
  status: 'active',
  role: { key: 'staff', name: 'Staff' },
  lastLoginAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  ...over,
})

export const roleRow = (over: Partial<RoleRow> = {}): RoleRow => ({
  id: '99999999-9999-4999-8999-999999999991',
  key: 'shop-helper',
  name: 'Shop helper',
  permissions: ['orders:read'],
  isSystem: false,
  memberCount: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  ...over,
})
