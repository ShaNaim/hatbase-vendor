import type { paths } from '@/lib/haatbase/schema'

/** The JSON of a successful answer, read from the generated OpenAPI types. */
type Answer<
  P extends keyof paths,
  M extends keyof paths[P],
  S extends number = 200,
> = paths[P][M] extends {
  responses: Record<S, { content: { 'application/json': infer B } }>
}
  ? B
  : never

/** The JSON body a call takes. */
type Input<P extends keyof paths, M extends keyof paths[P]> = paths[P][M] extends {
  requestBody?: { content: { 'application/json': infer B } }
}
  ? Exclude<B, undefined>
  : never

type Data<T> = T extends { data: infer D } ? D : never
type Row<T> = T extends readonly (infer R)[] ? R : never

export type Page<T> = { data: T[]; pageInfo: { nextCursor: string | null; hasMore: boolean } }

export type Me = Data<Answer<'/v1/admin/auth/me', 'get'>>
export type Entitlement = Row<Data<Answer<'/v1/admin/entitlements', 'get'>>>
export type UsageAnswer = Answer<'/v1/admin/usage', 'get'>
export type UsageRow = Row<UsageAnswer['data']>
export type Announcement = Row<Data<Answer<'/v1/admin/announcements', 'get'>>>

export type Summary = Data<Answer<'/v1/admin/analytics/summary', 'get'>>
export type Sales = Data<Answer<'/v1/admin/analytics/sales', 'get'>>
export type TopProducts = Data<Answer<'/v1/admin/analytics/top-products', 'get'>>

export type ProductRow = Row<Answer<'/v1/admin/products', 'get'>['data']>
export type ProductDetail = Data<Answer<'/v1/admin/products/{id}', 'get'>>
export type Variant = ProductDetail['variants'][number]
export type ProductMedia = ProductDetail['media'][number]
export type ProductCreate = Input<'/v1/admin/products', 'post'>
export type ProductPatch = Input<'/v1/admin/products/{id}', 'patch'>
export type VariantCreate = Input<'/v1/admin/products/{id}/variants', 'post'>
export type VariantPatch = Input<'/v1/admin/products/{id}/variants/{vid}', 'patch'>

export type CategoryNode = Row<Answer<'/v1/admin/categories', 'get'>['data']> & {
  children?: CategoryNode[]
}
export type CollectionRow = Row<Answer<'/v1/admin/collections', 'get'>['data']>
export type MediaRow = Row<Answer<'/v1/admin/media', 'get'>['data']>
export type MediaUpload = Data<Answer<'/v1/admin/media/uploads', 'post', 201>>
export type DataJob = Data<Answer<'/v1/admin/data-jobs/{id}', 'get'>>
export type OrderRow = Row<Answer<'/v1/admin/orders', 'get'>['data']>
export type OrderDetail = Data<Answer<'/v1/admin/orders/{id}', 'get'>>
export type OrderStatus = OrderDetail['status']
export type PaymentStatus = OrderDetail['paymentStatus']
export type ConfirmationStatus = OrderDetail['confirmationStatus']
export type OrderEvent = Row<Data<Answer<'/v1/admin/orders/{id}/events', 'get'>>>
export type OrderPayment = OrderDetail['payments'][number]
export type OrderRefund = OrderDetail['refunds'][number]
export type OrderShipment = OrderDetail['shipments'][number]
export type ShipmentStatus = OrderShipment['status']
export type ManualOrderBody = Input<'/v1/admin/orders', 'post'>
export type CustomerRow = Row<Answer<'/v1/admin/customers', 'get'>['data']>
export type CustomerDetail = Data<Answer<'/v1/admin/customers/{id}', 'get'>>
export type CustomerPatch = Input<'/v1/admin/customers/{id}', 'patch'>
export type CouponRow = Row<Answer<'/v1/admin/coupons', 'get'>['data']>
export type CouponBody = Input<'/v1/admin/coupons', 'post'>
export type ShippingZone = Row<Answer<'/v1/admin/shipping-zones', 'get'>['data']>
export type ShippingRateRow = ShippingZone['rates'][number]

export type StoreSettings = Data<Answer<'/v1/admin/store', 'get'>>
export type StorePatch = Input<'/v1/admin/store', 'patch'>
export type PageRow = Row<Answer<'/v1/admin/pages', 'get'>['data']>
export type PageBody = Input<'/v1/admin/pages', 'post'>
export type ShippingZoneBody = Input<'/v1/admin/shipping-zones', 'post'>
export type ShippingRateBody = Input<'/v1/admin/shipping-zones/{id}/rates', 'post'>
export type Gateway = Row<Data<Answer<'/v1/admin/payments/gateways', 'get'>>>
export type NotificationSetting = Row<Data<Answer<'/v1/admin/notifications/settings', 'get'>>>
export type TestRecipient = Row<Data<Answer<'/v1/admin/notifications/test-recipients', 'get'>>>
export type EmailSettings = Data<Answer<'/v1/admin/email/settings', 'get'>>
export type EmailTemplate = Row<Data<Answer<'/v1/admin/email/templates', 'get'>>>
export type WhatsappAccount = Data<Answer<'/v1/admin/whatsapp/account', 'get'>>
export type WhatsappTemplate = Row<Data<Answer<'/v1/admin/whatsapp/templates', 'get'>>>
export type StaffMember = Row<Data<Answer<'/v1/admin/staff', 'get'>>>
export type RoleRow = Row<Data<Answer<'/v1/admin/roles', 'get'>>>

// Billing, developers, logs, onboarding (Phase 7, part B)
export type SubscriptionAnswer = Data<Answer<'/v1/admin/billing/subscription', 'get'>>
export type Subscription = NonNullable<SubscriptionAnswer['current']>
export type BillingState = SubscriptionAnswer['billingState']
export type BillingPlan = Row<Data<Answer<'/v1/admin/billing/plans', 'get'>>>
export type PlanPrice = BillingPlan['prices'][number]
export type PlanEntitlement = BillingPlan['entitlements'][number]
export type AddonCatalogue = Data<Answer<'/v1/admin/billing/addons', 'get'>>
export type AddonOffer = AddonCatalogue['catalogue'][number]
export type AddonPurchase = AddonCatalogue['purchased'][number]
export type InvoiceRow = Row<Answer<'/v1/admin/billing/invoices', 'get'>['data']>
export type InvoiceDetail = Data<Answer<'/v1/admin/billing/invoices/{id}', 'get'>>
export type ApiKey = Row<Answer<'/v1/admin/api-keys', 'get'>['data']>
export type ApiKeyCreated = Data<Answer<'/v1/admin/api-keys', 'post', 201>>
export type ApiKeyCreate = Input<'/v1/admin/api-keys', 'post'>
export type ApiKeyPatch = Input<'/v1/admin/api-keys/{id}', 'patch'>
export type WebhookEvent = Row<Answer<'/v1/admin/webhook-events', 'get'>['data']>
export type Webhook = Row<Answer<'/v1/admin/webhooks', 'get'>['data']>
export type WebhookCreated = Data<Answer<'/v1/admin/webhooks', 'post', 201>>
export type WebhookCreate = Input<'/v1/admin/webhooks', 'post'>
export type WebhookPatch = Input<'/v1/admin/webhooks/{id}', 'patch'>
export type Delivery = Row<Answer<'/v1/admin/webhooks/{id}/deliveries', 'get'>['data']>
export type DeliveryDetail = Data<Answer<'/v1/admin/webhook-deliveries/{id}', 'get'>>
export type MessageRow = Row<Answer<'/v1/admin/messages', 'get'>['data']>
export type AuditEntry = Row<Answer<'/v1/admin/audit-logs', 'get'>['data']>
export type Onboarding = Data<Answer<'/v1/admin/onboarding', 'get'>>
export type LiveMode = Data<Answer<'/v1/admin/live-mode', 'get'>>

export type StockAdjust = Input<'/v1/admin/inventory/adjust', 'post'>
export type StockResult = Data<Answer<'/v1/admin/inventory/adjust', 'post'>>

/**
 * Every permission the API knows, in the order its role body lists them. There is no endpoint
 * for this list (API_FEEDBACK 62); the type check below keeps it equal to the API's own enum.
 */
export const PERMISSIONS = [
  'store:read',
  'store:write',
  'products:read',
  'products:write',
  'categories:read',
  'categories:write',
  'media:read',
  'media:write',
  'customers:read',
  'customers:write',
  'orders:read',
  'orders:write',
  'coupons:read',
  'coupons:write',
  'shipping:read',
  'shipping:write',
  'reviews:read',
  'reviews:write',
  'notifications:read',
  'notifications:write',
  'webhooks:read',
  'webhooks:write',
  'api_keys:read',
  'api_keys:write',
  'staff:read',
  'staff:write',
  'billing:read',
  'billing:write',
  'analytics:read',
  'analytics:write',
  'audit:read',
  'audit:write',
] as const

/** Permission keys the API puts in `auth/me`. */
export type Permission = (typeof PERMISSIONS)[number]

/** Fails the type check when this list and the API's enum drift apart, in either direction. */
type ApiPermission = Input<'/v1/admin/roles', 'post'>['permissions'][number]
export type PermissionsMatchTheApi = [Permission] extends [ApiPermission]
  ? [ApiPermission] extends [Permission]
    ? true
    : never
  : never
export const permissionsMatchTheApi: PermissionsMatchTheApi = true
