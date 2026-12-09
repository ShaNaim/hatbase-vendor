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

export type StockAdjust = Input<'/v1/admin/inventory/adjust', 'post'>
export type StockResult = Data<Answer<'/v1/admin/inventory/adjust', 'post'>>

/** Permission keys the API puts in `auth/me` (read from a live answer). */
export type Permission =
  | 'products:read'
  | 'products:write'
  | 'categories:read'
  | 'categories:write'
  | 'media:read'
  | 'media:write'
  | 'orders:read'
  | 'orders:write'
  | 'customers:read'
  | 'customers:write'
  | 'coupons:read'
  | 'coupons:write'
  | 'shipping:read'
  | 'analytics:read'
  | 'billing:read'
  | 'api_keys:read'
