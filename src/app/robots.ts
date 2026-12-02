import type { MetadataRoute } from 'next'
import { publicEnv } from '@/lib/env/public'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api', '/en/search', '/bn/search'],
    },
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
    host: publicEnv.siteUrl,
  }
}
