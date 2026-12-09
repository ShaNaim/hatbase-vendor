import type { ProductDetail, Variant, VariantPatch } from './types'

export const MAX_OPTIONS = 3
export const MAX_VALUES_PER_OPTION = 50
/** The API refuses more than this many variants for one product, whatever the plan says. */
export const MAX_VARIANTS = 500

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** "Clay Diya (Set of 6)!" -> "clay-diya-set-of-6". Latin letters and digits only; Bengali titles give "". */
export function slugify(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
}

export type OptionDraft = { name: string; values: string }

export type OptionsResult =
  | { ok: true; options: { name: string; values: string[] }[]; variantCount: number }
  | { ok: false; error: string }

/**
 * Turns what was typed (a name and "S, M, L" per option) into the `PUT options` body. Names and
 * values are trimmed, empty ones dropped, repeated values (any case) kept once. Complains in
 * plain words about what the API would refuse anyway, so the form can say it first.
 */
export function buildOptions(drafts: readonly OptionDraft[]): OptionsResult {
  const options: { name: string; values: string[] }[] = []
  const names = new Set<string>()
  for (const d of drafts) {
    const name = d.name.trim()
    const seen = new Set<string>()
    const values: string[] = []
    for (const raw of d.values.split(/[,\n]/)) {
      const v = raw.trim()
      if (!v || seen.has(v.toLowerCase())) continue
      seen.add(v.toLowerCase())
      values.push(v)
    }
    if (!name && values.length === 0) continue
    if (!name) return { ok: false, error: 'Give every option a name, such as Size or Colour.' }
    if (names.has(name.toLowerCase()))
      return { ok: false, error: `There are two options called "${name}".` }
    if (values.length === 0) return { ok: false, error: `Add at least one value for ${name}.` }
    if (values.length > MAX_VALUES_PER_OPTION)
      return { ok: false, error: `${name} can have at most ${MAX_VALUES_PER_OPTION} values.` }
    names.add(name.toLowerCase())
    options.push({ name, values })
  }
  if (options.length > MAX_OPTIONS)
    return { ok: false, error: `A product can have at most ${MAX_OPTIONS} options.` }
  const variantCount = options.length === 0 ? 1 : options.reduce((n, o) => n * o.values.length, 1)
  if (variantCount > MAX_VARIANTS)
    return { ok: false, error: `That makes ${variantCount} variants; the most is ${MAX_VARIANTS}.` }
  return { ok: true, options, variantCount }
}

export function optionsToDrafts(options: ProductDetail['options']): OptionDraft[] {
  return [...options]
    .sort((a, b) => a.position - b.position)
    .map((o) => ({
      name: o.name,
      values: [...o.values]
        .sort((a, b) => a.position - b.position)
        .map((v) => v.value)
        .join(', '),
    }))
}

/**
 * What a `PUT options` would take away: variants whose option/value pairs vanish are retired
 * (their stock zeroed). Returns how many existing variants survive, so the form can warn first.
 */
export function variantsLostByOptions(
  variants: readonly Variant[],
  options: { name: string; values: string[] }[],
): number {
  if (variants.length === 0 || variants.every((v) => v.isDefault)) return 0
  const allowed = new Map(
    options.map((o) => [o.name.toLowerCase(), new Set(o.values.map((v) => v.toLowerCase()))]),
  )
  return variants.filter(
    (v) =>
      !v.optionValues.every((ov) =>
        allowed.get(ov.optionName.toLowerCase())?.has(ov.value.toLowerCase()),
      ) || v.optionValues.length !== options.length,
  ).length
}

/** The label of a variant: "Small / Red", or "Default" for the hidden one. */
export function variantLabel(v: Pick<Variant, 'title' | 'optionValues' | 'isDefault'>): string {
  if (v.isDefault) return 'Default'
  const parts = v.optionValues.map((o) => o.value)
  return parts.length > 0 ? parts.join(' / ') : v.title
}

/** The editable fields of a variant, as the form holds them (text for numbers). */
export type VariantFields = {
  price: number
  compareAtPrice: number | null
  sku: string | null
  barcode: string | null
  weightGrams: number | null
  lowStockThreshold: number
  trackInventory: boolean
  allowBackorder: boolean
}

export function fieldsOf(v: Variant): VariantFields {
  return {
    price: v.price,
    compareAtPrice: v.compareAtPrice,
    sku: v.sku,
    barcode: v.barcode,
    weightGrams: v.weightGrams,
    lowStockThreshold: v.lowStockThreshold,
    trackInventory: v.trackInventory,
    allowBackorder: v.allowBackorder,
  }
}

/** Only the fields that changed: a PATCH that sends nothing it does not mean to change. */
export function diffVariant(before: VariantFields, after: VariantFields): VariantPatch {
  const patch: Record<string, unknown> = {}
  for (const k of Object.keys(after) as (keyof VariantFields)[]) {
    if (before[k] !== after[k]) patch[k] = after[k]
  }
  return patch as VariantPatch
}

/** Every option needs exactly one value for a new variant; returns the ids in option order. */
export function pickOptionValueIds(
  product: Pick<ProductDetail, 'options'>,
  chosen: Record<string, string>,
): string[] | null {
  const ids: string[] = []
  for (const o of product.options) {
    const id = chosen[o.id]
    if (!id) return null
    ids.push(id)
  }
  return ids
}

export function missingCombinations(product: ProductDetail): number {
  if (product.options.length === 0) return 0
  const total = product.options.reduce((n, o) => n * Math.max(1, o.values.length), 1)
  return Math.max(0, total - product.variants.filter((v) => !v.isDefault).length)
}

export type ImageItem = { mediaId: string; variantId: string | null; alt: string }

/** Moves one item; out-of-range moves return the list unchanged. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length)
    return [...list]
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item as T)
  return next
}

/** The `PUT media` body: the whole list, positions 0..n-1 in the order shown. */
export function mediaPayload(items: readonly ImageItem[]) {
  return items.map((it, position) => ({
    mediaId: it.mediaId,
    variantId: it.variantId,
    alt: it.alt.trim() || null,
    position,
  }))
}

export function imagesOf(product: Pick<ProductDetail, 'media'>): ImageItem[] {
  return [...product.media]
    .sort((a, b) => a.position - b.position)
    .map((m) => ({ mediaId: m.mediaId, variantId: m.variantId ?? null, alt: m.alt ?? '' }))
}

/** Price shown on a list row: one price, or "from-to". */
export function priceRange(min: number, max: number, format: (paisa: number) => string): string {
  return min === max ? format(min) : `${format(min)} to ${format(max)}`
}

/** Tags typed as "a, b, c" -> unique, trimmed, at most 20 of 40 characters. */
export function parseTags(text: string): string[] {
  const out: string[] = []
  for (const raw of text.split(',')) {
    const t = raw.trim().slice(0, 40)
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t)
  }
  return out.slice(0, 20)
}
