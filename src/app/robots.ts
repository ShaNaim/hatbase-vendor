import type { MetadataRoute } from 'next'
import { publicEnv } from '@/lib/env/public'
import { routing } from '@/i18n/routing'

/** Pages about one shopper or one order: never indexed, never crawled. */
export const PRIVATE_PAGES = ['cart', 'checkout', 'order', 'track', 'recover'] as const

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/api',
        ...routing.locales.map((l) => `/${l}/search`),
        ...routing.locales.flatMap((l) => PRIVATE_PAGES.map((p) => `/${l}/${p}`)),
      ],
    },
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
    host: publicEnv.siteUrl,
  }
}
