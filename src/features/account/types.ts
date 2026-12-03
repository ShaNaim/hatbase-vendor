import type { paths } from '@/lib/haatbase/schema'

type JsonOk<
  P extends keyof paths,
  M extends 'get' | 'post' | 'patch' | 'delete',
  C extends number,
> =
  paths[P] extends Record<M, { responses: Record<C, { content: { 'application/json': infer B } }> }>
    ? B
    : never

export type Customer = JsonOk<'/v1/store/me', 'get', 200>['data']
export type Address = JsonOk<'/v1/store/me/addresses', 'get', 200>['data'][number]
export type AddressInput = NonNullable<
  paths['/v1/store/me/addresses']['post']['requestBody']
>['content']['application/json']
export type ProfileInput = NonNullable<
  paths['/v1/store/me']['patch']['requestBody']
>['content']['application/json']
export type OrderList = JsonOk<'/v1/store/me/orders', 'get', 200>
export type OrderRow = OrderList['data'][number]
export type WishlistPage = JsonOk<'/v1/store/me/wishlist', 'get', 200>
export type WishlistItem = WishlistPage['data'][number]
