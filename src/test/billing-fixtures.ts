import type {
  AddonOffer,
  AddonPurchase,
  BillingPlan,
  PlanEntitlement,
  Subscription,
} from '@/features/admin/types'

export const ent = (
  key: string,
  value: number | boolean | string,
  type: PlanEntitlement['type'] = typeof value === 'boolean' ? 'feature' : 'limit',
  unit: string | null = null,
): PlanEntitlement => ({
  key,
  name: key.replace(/[\W_]+/g, ' '),
  category: 'catalog_media',
  type,
  unit,
  enumValues: null,
  value,
})

export const plan = (
  slug: string,
  monthly: number,
  entitlements: PlanEntitlement[],
  extra: Partial<BillingPlan> = {},
): BillingPlan => ({
  slug,
  name: slug[0]!.toUpperCase() + slug.slice(1),
  description: null,
  badge: null,
  trialDays: 0,
  setupFee: 0,
  currency: 'BDT',
  prices: [
    { interval: 'month', currency: 'BDT', amount: monthly },
    { interval: 'year', currency: 'BDT', amount: monthly * 10 },
  ],
  entitlements,
  isCurrent: false,
  ...extra,
})

export const GROWTH = plan(
  'growth',
  200000,
  [ent('products.max', 500), ent('coupons.enabled', true), ent('bulk_import.enabled', true)],
  { isCurrent: true },
)
export const STARTER = plan('starter', 50000, [
  ent('products.max', 50),
  ent('coupons.enabled', true),
  ent('bulk_import.enabled', false),
])
export const SCALE = plan('scale', 500000, [
  ent('products.max', -1),
  ent('coupons.enabled', true),
  ent('bulk_import.enabled', true),
])

export const subscription = (extra: Partial<Subscription> = {}): Subscription => ({
  id: 's1',
  storeId: 'st',
  status: 'active',
  provider: 'manual',
  plan: { id: 'p1', slug: 'growth', name: 'Growth' },
  version: { id: 'v1', version: 1, name: 'Growth v1' },
  price: { interval: 'month', currency: 'BDT', amount: 200000 },
  trialEndsAt: null,
  currentPeriodStart: '2026-12-01T00:00:00.000Z',
  currentPeriodEnd: '2027-01-01T00:00:00.000Z',
  cancelAtPeriodEnd: false,
  cancelledAt: null,
  cancelReason: null,
  endedAt: null,
  scheduledChange: null,
  addons: [],
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  ...extra,
})

export const OFFER: AddonOffer = {
  key: 'extra-staff',
  name: 'Extra staff seat',
  description: 'One more staff account.',
  price: 30000,
  currency: 'BDT',
  billing: 'monthly',
}

export const PURCHASE: AddonPurchase = {
  id: '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b',
  subscriptionId: 's1',
  addonId: 'a1',
  key: 'extra-staff',
  name: 'Extra staff seat',
  quantity: 1,
  status: 'active',
  unitPrice: 30000,
  currency: 'BDT',
  billing: 'monthly',
  startsAt: null,
  endsAt: null,
  grantedByAdminId: null,
  invoiceId: null,
  createdAt: '2026-12-01T00:00:00.000Z',
}
