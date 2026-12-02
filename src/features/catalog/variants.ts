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

/** The variant after choosing a value, or undefined when that combination does not exist. */
export function chooseValue<V extends PickableVariant>(
  variants: readonly V[],
  selection: Selection,
  optionId: string,
  valueId: string,
): V | undefined {
  const found = matching(variants, { ...selection, [optionId]: valueId })
  return found.find((v) => v.inStock) ?? found[0]
}
