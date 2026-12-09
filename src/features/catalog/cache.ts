import type { RequestFetch } from '@/lib/haatbase/client'

/** How long a cached answer is served before the next request refreshes it. */
export const REVALIDATE_SECONDS = 60
/** Give up on the API after this long, so a hung API becomes the error screen. */
export const REQUEST_TIMEOUT_MS = 8000

/** The tags the webhook handler and the staff handler (`revalidation.ts`) expire. */
export const tags = {
  store: 'store',
  catalog: 'catalog',
  product: (slug: string) => `product:${slug}`,
  category: (slug: string) => `category:${slug}`,
  collection: (slug: string) => `collection:${slug}`,
  /** Every custom page, so a write need not know a page's old slug. */
  pages: 'pages',
  page: (slug: string) => `page:${slug}`,
} as const

export type CacheOptions =
  | { tags: string[]; revalidate?: number }
  /** Never cached: arbitrary user input such as search terms. */
  | { noStore: true }

/**
 * A fetch for openapi-fetch that attaches Next's cache options. openapi-fetch
 * passes a `Request`, which carries no `next` field, so the request is
 * rebuilt as (url, init). Next stores only successful answers, so a failure is
 * never served as if it were data.
 */
export function cachedFetch(options: CacheOptions, base: typeof fetch = fetch): RequestFetch {
  return (request) => {
    const init: RequestInit & { next?: { tags: string[]; revalidate: number } } = {
      method: request.method,
      headers: request.headers,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    }
    if ('noStore' in options) init.cache = 'no-store'
    else init.next = { tags: options.tags, revalidate: options.revalidate ?? REVALIDATE_SECONDS }
    return base(request.url, init)
  }
}
