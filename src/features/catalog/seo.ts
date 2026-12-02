import type { Metadata } from 'next'
import { routing, type Locale } from '@/i18n/routing'
import type { ApiImage } from './types'
import { largestUrl } from './image'
import { safeExternalUrl } from '@/lib/safe-url'

/** `/shop` in `/en/shop` form; the home page is just `/en`. */
export function localePath(locale: Locale, path: string): string {
  return path === '/' ? `/${locale}` : `/${locale}${path}`
}

/**
 * The canonical URL is always the plain page (never a filtered or paged one) and
 * every language is listed, with English as the default for everyone else.
 */
export function alternatesFor(locale: Locale, path: string): NonNullable<Metadata['alternates']> {
  return {
    canonical: localePath(locale, path),
    languages: {
      ...Object.fromEntries(routing.locales.map((l) => [l, localePath(l, path)])),
      'x-default': localePath(routing.defaultLocale, path),
    },
  }
}

/** Search engines should skip filtered, sorted and paged lists but follow their links. */
export const NOINDEX_FOLLOW: Metadata['robots'] = { index: false, follow: true }

const OG_LOCALE: Record<Locale, string> = { en: 'en_US', bn: 'bn_BD' }

/** Open Graph and Twitter tags, with an image only when there is one. */
export function socialMetadata(args: {
  locale: Locale
  path: string
  title: string
  description: string | undefined
  siteName: string
  type?: 'website' | 'article'
  image?: Pick<ApiImage, 'url' | 'renditions' | 'alt' | 'width' | 'height'> | null
}): Pick<Metadata, 'openGraph' | 'twitter'> {
  const url = safeExternalUrl(args.image?.url) ? largestUrl(args.image as ApiImage) : null
  const images = url
    ? [
        {
          url,
          alt: args.image?.alt ?? args.title,
          width: args.image?.width,
          height: args.image?.height,
        },
      ]
    : undefined
  return {
    openGraph: {
      type: args.type ?? 'website',
      url: localePath(args.locale, args.path),
      title: args.title,
      ...(args.description ? { description: args.description } : {}),
      siteName: args.siteName,
      locale: OG_LOCALE[args.locale],
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? 'summary_large_image' : 'summary',
      title: args.title,
      ...(args.description ? { description: args.description } : {}),
      ...(images ? { images: images.map((i) => i.url) } : {}),
    },
  }
}
