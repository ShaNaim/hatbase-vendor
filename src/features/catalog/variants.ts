/** Picking a variant from option choices. Pure, so it can be tested without a page. */

export type OptionValue = { id: string; value: string }
export type VariantOption = { id: string; name: string; values: readonly OptionValue[] }
export type PickableVariant = {
  id: string
  inStock: boolean
  isDefault: boolean
  optionValueIds: readonly string[]
}
/** option id -> chosen value id */
export type Selection = Readonly<Record<string, string>>
export type ValueStatus = 'available' | 'sold_out' | 'unavailable'

/** The variant named by `?variant=`, else the first one in stock, else the first. */
export function initialVariant<V extends PickableVariant>(
  variants: readonly V[],
  requestedId: string | undefined,
): V | undefined {
  return (
    variants.find((v) => v.id === requestedId) ?? variants.find((v) => v.inStock) ?? variants[0]
  )
}

export function selectionOf(
  options: readonly VariantOption[],
  variant: PickableVariant | undefined,
): Selection {
  const out: Record<string, string> = {}
  if (!variant) return out
  for (const option of options) {
    const chosen = option.values.find((v) => variant.optionValueIds.includes(v.id))
    if (chosen) out[option.id] = chosen.id
  }
  return out
}

function matching<V extends PickableVariant>(variants: readonly V[], selection: Selection): V[] {
  const wanted = Object.values(selection)
  return variants.filter((v) => wanted.every((id) => v.optionValueIds.includes(id)))
}

/** Whether choosing `valueId` for `optionId` (other choices unchanged) leads anywhere. */
export function valueStatus(
  variants: readonly PickableVariant[],
  selection: Selection,
  optionId: string,
  valueId: string,
): ValueStatus {
  const found = matching(variants, { ...selection, [optionId]: valueId })
  if (found.length === 0) return 'unavailable'
  return found.some((v) => v.inStock) ? 'available' : 'sold_out'
}

/**
 * The variant after choosing a value. When that exact combination does not exist,
 * the closest variant that has the value is used and the other choices follow it,
 * so every variant can be reached. Undefined only when no variant has the value.
 */
export function chooseValue<V extends PickableVariant>(
  variants: readonly V[],
  selection: Selection,
  optionId: string,
  valueId: string,
): V | undefined {
  const exact = matching(variants, { ...selection, [optionId]: valueId })
  if (exact.length > 0) return exact.find((v) => v.inStock) ?? exact[0]
  const kept = Object.entries(selection)
    .filter(([id]) => id !== optionId)
    .map(([, value]) => value)
  const score = (v: V) =>
    kept.filter((id) => v.optionValueIds.includes(id)).length * 2 + (v.inStock ? 1 : 0)
  return variants
    .filter((v) => v.optionValueIds.includes(valueId))
    .reduce<V | undefined>((best, v) => (!best || score(v) > score(best) ? v : best), undefined)
}
