import { tags } from '@/features/catalog/cache'

/**
 * Storefront cache areas a staff write can change, and the tags that hold them. Store info
 * (name, contact, announcement, policies, branding, payment methods) is one cached answer under
 * `store`. Every page is cached under its own `page:<slug>` and all of them under `pages`, so a
 * renamed slug is covered without knowing the old one.
 */
export const REVALIDATION = {
  store: [tags.store],
  pages: [tags.pages],
} as const satisfies Record<string, readonly string[]>
