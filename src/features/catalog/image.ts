import type { ApiImage } from './types'

/** `url 160w, url 480w, ...` from the API's renditions, smallest first. */
export function srcSet(image: Pick<ApiImage, 'renditions'>): string | undefined {
  const entries = Object.values(image.renditions ?? {})
    .filter((r): r is { url: string; width: number; height: number } => Boolean(r?.url && r.width))
    .sort((a, b) => a.width - b.width)
  if (entries.length === 0) return undefined
  return entries.map((r) => `${r.url} ${r.width}w`).join(', ')
}

/** The largest rendition's URL (for social previews), else the image URL. */
export function largestUrl(image: Pick<ApiImage, 'url' | 'renditions'>): string {
  const entries = Object.values(image.renditions ?? {})
    .filter((r): r is { url: string; width: number; height: number } => Boolean(r?.url && r.width))
    .sort((a, b) => b.width - a.width)
  return entries[0]?.url ?? image.url
}
