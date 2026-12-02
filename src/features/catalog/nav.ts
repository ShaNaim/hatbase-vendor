import type { Locale } from '@/i18n/routing'
import { localise } from './localise'
import type { Category } from './types'

export type NavCategory = {
  slug: string
  name: string
  lang: 'en' | undefined
  children: NavCategory[]
}

/** The category tree with names for the page's language. */
export function buildNav(categories: readonly Category[], locale: Locale): NavCategory[] {
  return categories.map((c) => {
    const name = localise(c.translations, locale, 'name', c.name)
    return {
      slug: c.slug,
      name: name?.text ?? c.slug,
      lang: name?.lang,
      children: buildNav(c.children ?? [], locale),
    }
  })
}

/** Every category in the tree, flattened (parents first). */
export function flattenCategories<T extends { children: T[] }>(tree: readonly T[]): T[] {
  return tree.flatMap((node) => [node, ...flattenCategories(node.children)])
}
