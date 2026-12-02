import type { paths } from '@/lib/haatbase/schema'

type Json<P extends keyof paths> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer B } } } }
}
  ? B extends { data: infer D }
    ? D
    : never
  : never

/** Everything below is read straight from the generated API types. */
export type StoreInfo = Json<'/v1/store/info'>
export type Category = Json<'/v1/store/categories'>[number]
export type CategoryDetail = Json<'/v1/store/categories/{slug}'>
export type ProductList =
  paths['/v1/store/products']['get']['responses'][200]['content']['application/json']
export type ProductSummary = ProductList['data'][number]
export type ProductDetail = Json<'/v1/store/products/{slug}'>
export type SearchResults = Json<'/v1/store/search'>
export type StorePage = Json<'/v1/store/pages/{slug}'>
export type CollectionDetail = Json<'/v1/store/collections/{slug}'>
export type PageInfo = ProductList['pageInfo']
export type ApiImage = NonNullable<StoreInfo['logo']>
export type ProductQuery = NonNullable<paths['/v1/store/products']['get']['parameters']['query']>
