import type { paths } from '@/lib/haatbase/schema'

type Ok<P extends keyof paths, M extends 'get' | 'post' | 'patch' | 'delete', C extends number> =
  paths[P] extends Record<M, { responses: Record<C, { content: { 'application/json': infer B } }> }>
    ? B
    : never

export type Cart = Ok<'/v1/store/cart', 'get', 200> extends { data: infer D } ? D : never
export type CartLine = Cart['items'][number]
export type CartWarning = CartLine['warnings'][number]
export type ShippingRates =
  Ok<'/v1/store/cart/shipping-rates', 'get', 200> extends {
    data: infer D
  }
    ? D
    : never
export type ShippingRate = ShippingRates['rates'][number]
export type CheckoutResult =
  Ok<'/v1/store/checkout', 'post', 201> extends { data: infer D } ? D : never
export type Order = Ok<'/v1/store/orders/{id}', 'get', 200> extends { data: infer D } ? D : never
export type TrackedOrder =
  Ok<'/v1/store/orders/track', 'get', 200> extends { data: infer D } ? D : never
export type CheckoutBody = NonNullable<
  paths['/v1/store/checkout']['post']['requestBody']
>['content']['application/json']
