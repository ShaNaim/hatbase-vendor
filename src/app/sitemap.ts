import type { MetadataRoute } from 'next'
import { getCategories, getStoreInfo, listProducts } from '@/features/catalog/api'
import { fail } from '@/features/catalog/errors'
import { buildSitemap, collectProductSlugs } from '@/features/catalog/sitemap-data'
import { publicEnv } from '@/lib/env/public'

/**
 * Built per request from the API (through the same cache as the pages), never at
 * build time. If the API fails, the answer is a small sitemap, not a 500.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    const [info, categories] = await Promise.all([getStoreInfo(), getCategories()])
    const { slugs } = info.ok
      ? await collectProductSlugs((cursor) =>
          listProducts({ sort: 'newest', limit: 100, ...(cursor ? { cursor } : {}) }),
        )
      : { slugs: [] }
    return buildSitemap({ site: publicEnv.siteUrl, info, categories, productSlugs: slugs })
  } catch (error) {
    // Next signals "this must be dynamic" by throwing; that must pass through.
    if (error instanceof Error && 'digest' in error) throw error
    const down = fail({ kind: 'unavailable', requestId: undefined })
    return buildSitemap({ site: publicEnv.siteUrl, info: down, categories: down, productSlugs: [] })
  }
}
