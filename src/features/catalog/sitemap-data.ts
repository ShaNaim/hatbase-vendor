import type { MetadataRoute } from 'next'
import { routing } from '@/i18n/routing'
import type { Result } from './errors'
import { flattenCategories } from './nav'
import { localePath } from './seo'
import type { Category, ProductList, StoreInfo } from './types'

export const MAX_PRODUCT_PAGES = 50
export const SITEMAP_URL_CAP = 5000
const POLICY_KINDS = ['returns', 'shipping', 'privacy', 'terms'] as const

/** Pages through the product list. A failed page ends the walk; what was found so far is kept. */
export async function collectProductSlugs(
  fetchPage: (cursor: string | undefined) => Promise<Result<ProductList>>,
  maxPages = MAX_PRODUCT_PAGES,
): Promise<{ slugs: string[]; complete: boolean }> {
  const slugs: string[] = []
  let cursor: string | undefined
  for (let page = 0; page < maxPages; page++) {
    const result = await fetchPage(cursor)
    if (!result.ok) return { slugs, complete: false }
    slugs.push(...result.data.data.map((p) => p.slug))
    const { hasMore, nextCursor } = result.data.pageInfo
    if (!hasMore || !nextCursor) return { slugs, complete: true }
    cursor = nextCursor
  }
  return { slugs, complete: false }
}

/** One sitemap entry per language, each listing the others as alternates. */
function entriesFor(site: string, path: string): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(
    routing.locales.map((l) => [l, `${site}${localePath(l, path)}`]),
  )
  return routing.locales.map((l) => ({
    url: `${site}${localePath(l, path)}`,
    alternates: { languages },
  }))
}

export type SitemapInput = {
  site: string
  info: Result<StoreInfo>
  categories: Result<Category[]>
  productSlugs: string[]
}

/**
 * Home and shop always; the rest only for what the API returned. With the API
 * down this is the minimal two-page sitemap, never an error.
 */
export function buildSitemap({
  site,
  info,
  categories,
  productSlugs,
}: SitemapInput): MetadataRoute.Sitemap {
  const paths: string[] = ['/', '/shop']
  if (info.ok && !info.data.maintenanceMode) {
    paths.push('/contact')
    for (const kind of POLICY_KINDS) {
      const policy = info.data.policies?.[kind]
      const translated = info.data.translations?.bn?.[`policies.${kind}`]
      if ((policy && policy.trim()) || (translated && translated.trim()))
        paths.push(`/policies/${kind}`)
    }
    for (const page of info.data.pages ?? []) paths.push(`/pages/${page.slug}`)
  }
  if (categories.ok) {
    const flat = flattenCategories(
      categories.data as unknown as { slug: string; children: never[] }[],
    )
    for (const c of flat) paths.push(`/category/${c.slug}`)
  }
  for (const slug of productSlugs) paths.push(`/product/${slug}`)
  return paths.flatMap((p) => entriesFor(site, p)).slice(0, SITEMAP_URL_CAP)
}
