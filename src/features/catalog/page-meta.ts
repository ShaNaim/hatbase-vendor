import type { Metadata } from 'next'
import type { Locale } from '@/i18n/routing'
import { isLocale } from '@/i18n/routing'
import { getStoreInfo } from './api'
import { alternatesFor, NOINDEX_FOLLOW, socialMetadata } from './seo'
import type { ApiImage } from './types'

/** A validated locale, or undefined for a URL that should be a 404. */
export function asLocale(value: string): Locale | undefined {
  return isLocale(value) ? value : undefined
}

/** Builds the metadata every page shares: title, description, canonical, languages, social tags. */
export async function pageMetadata(args: {
  locale: Locale
  path: string
  title: string
  description?: string | undefined
  image?: Pick<ApiImage, 'url' | 'renditions' | 'alt' | 'width' | 'height'> | null | undefined
  /** True for filtered, sorted, paged or searched lists. */
  noindex?: boolean
  type?: 'website' | 'article'
}): Promise<Metadata> {
  const info = await getStoreInfo()
  const siteName = info.ok ? info.data.name : 'Mati & Moni'
  const image = args.image ?? (info.ok ? info.data.og : null)
  return {
    title: args.title,
    ...(args.description ? { description: args.description } : {}),
    alternates: alternatesFor(args.locale, args.path),
    ...(args.noindex ? { robots: NOINDEX_FOLLOW } : {}),
    ...socialMetadata({
      locale: args.locale,
      path: args.path,
      title: args.title,
      description: args.description,
      siteName,
      image,
      ...(args.type ? { type: args.type } : {}),
    }),
  }
}
