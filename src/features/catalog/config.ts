/**
 * Which collections the home page shows, in order. The API has no list or
 * "featured" flag for collections (API feedback 7), so the slugs live here.
 * The first is the featured one and gets more room. A slug that does not
 * exist is skipped without a word.
 */
export const HOME_COLLECTIONS: readonly { slug: string; count: number }[] = [
  { slug: 'featured', count: 8 },
  { slug: 'for-the-table', count: 4 },
  { slug: 'gift-ideas', count: 4 },
]

export const NEW_ARRIVALS_COUNT = 8
export const PRODUCTS_PER_PAGE = 24
