import { me } from './admin-utils'
import type { CouponRow, OrderDetail, OrderRow } from '@/features/admin/types'

export const ALL_PERMISSIONS = [
  'products:read',
  'orders:read',
  'orders:write',
  'customers:read',
  'customers:write',
  'coupons:read',
  'coupons:write',
  'categories:read',
  'shipping:read',
]

/** `auth/me` answer with exactly these permissions. */
export const meRoute = (permissions: string[] = ALL_PERMISSIONS) => ({
  'GET /admin/api/auth/me': () => ({ body: { data: { ...me, permissions } } }),
})

export const ORDER_ID = '11111111-1111-4111-8111-111111111111'

const address = {
  name: 'Rahim Uddin',
  phone: '+8801712345678',
  line1: 'House 12, Road 3',
  line2: null,
  area: 'Dhanmondi',
  district: 'Dhaka',
  division: null,
  postalCode: '1205',
  country: 'BD',
}

export function orderDetail(over: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: ORDER_ID,
    number: 1001,
    status: 'pending',
    paymentStatus: 'unpaid',
    paymentMethod: 'cod',
    confirmationStatus: 'awaiting',
    source: 'storefront',
    currency: 'BDT',
    grandTotal: 123_400,
    itemCount: 2,
    customer: {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Rahim Uddin',
      email: null,
      phone: '+8801712345678',
    },
    placedAt: '2026-12-09T05:00:00.000Z',
    subtotal: 110_000,
    discountTotal: 0,
    shippingTotal: 13_400,
    taxTotal: 0,
    taxInclusive: true,
    items: [
      {
        id: '33333333-3333-4333-8333-333333333333',
        productId: 'p',
        variantId: 'v',
        title: 'Clay Diya',
        variantTitle: 'Large',
        sku: 'DIYA-L',
        options: {},
        imageUrl: null,
        unitPrice: 55_000,
        quantity: 2,
        discountAmount: 0,
        taxAmount: 0,
        total: 110_000,
      },
    ],
    shippingAddress: address,
    billingAddress: null,
    shippingRate: {
      rateId: 'r',
      name: 'Standard',
      zoneName: 'Dhaka',
      baseAmount: 13_400,
      amount: 13_400,
      freeReason: null,
    },
    coupon: null,
    payments: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        method: 'cod',
        provider: null,
        status: 'pending',
        amount: 123_400,
        currency: 'BDT',
        redirectUrl: null,
      },
    ],
    refunds: [],
    refundedTotal: 0,
    shipments: [],
    customerNote: null,
    cancelReason: null,
    whatsappOptIn: false,
    reservedUntil: null,
    confirmedAt: null,
    shippedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    expiredAt: null,
    ...over,
  } as OrderDetail
}

export function orderRow(n: number, over: Partial<OrderRow> = {}): OrderRow {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    number: 1000 + n,
    status: 'pending',
    paymentStatus: 'unpaid',
    paymentMethod: 'cod',
    confirmationStatus: 'awaiting',
    source: 'storefront',
    currency: 'BDT',
    grandTotal: 100_000 + n,
    itemCount: 1,
    customer: { id: null, name: `Buyer ${n}`, email: null, phone: null },
    placedAt: '2026-12-09T05:00:00.000Z',
    ...over,
  } as OrderRow
}

export function couponRow(over: Partial<CouponRow> = {}): CouponRow {
  return {
    id: '55555555-5555-4555-8555-555555555555',
    code: 'EID10',
    type: 'percentage',
    value: 1000,
    minSubtotal: null,
    maxDiscount: null,
    startsAt: null,
    endsAt: null,
    usageLimit: null,
    perCustomerLimit: null,
    usedCount: 0,
    appliesTo: 'all',
    productIds: [],
    categoryIds: [],
    status: 'active',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  }
}
