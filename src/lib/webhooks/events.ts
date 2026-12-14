import { tags } from '@/features/catalog/cache'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A slug the cache tags can hold: short and free of anything odd. Everything else is ignored. */
const slugOf = (v: unknown): string | null =>
  typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,199}$/i.test(v) ? v : null

function slugsOf(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  return list.flatMap((item) => (isObj(item) ? [slugOf(item.slug)] : [])).filter((s) => s !== null)
}

/**
 * The storefront cache tags a delivery makes stale. The `data` of `product.created|updated` is
 * the admin product (slug, `categories[]` and `collections[]` with slugs); of `product.deleted`
 * it is `{ id, title, slug }`; of `stock.low` it names the product by id and title only, so a
 * slug is used when present and the whole `catalog` tag otherwise. Anything else, and any shape
 * that is not what it should be, expires nothing. Never throws.
 */
export function tagsForEvent(type: unknown, data: unknown): string[] {
  const d = isObj(data) ? data : {}
  switch (type) {
    case 'product.created':
    case 'product.updated':
    case 'product.deleted': {
      const out: string[] = [tags.catalog]
      const slug = slugOf(d.slug)
      if (slug) out.push(tags.product(slug))
      for (const s of slugsOf(d.categories)) out.push(tags.category(s))
      for (const s of slugsOf(d.collections)) out.push(tags.collection(s))
      return [...new Set(out)]
    }
    case 'stock.low': {
      const slug = slugOf(d.slug)
      return slug ? [tags.product(slug), tags.catalog] : [tags.catalog]
    }
    default:
      return []
  }
}
