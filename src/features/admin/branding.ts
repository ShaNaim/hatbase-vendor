import type { StorePatch, StoreSettings } from './types'

export const BRAND_SLOTS = [
  {
    key: 'logo',
    field: 'logoMediaId',
    label: 'Logo',
    hint: 'Shown in the header. A square or wide picture on a plain background.',
  },
  {
    key: 'favicon',
    field: 'faviconMediaId',
    label: 'Favicon',
    hint: 'The small icon in the browser tab. Square works best.',
  },
  {
    key: 'banner',
    field: 'bannerMediaId',
    label: 'Banner',
    hint: 'The wide picture on the home page.',
  },
  {
    key: 'og',
    field: 'ogMediaId',
    label: 'Share picture',
    hint: 'Shown when a link to the shop is shared. About 1200 by 630 pixels.',
  },
] as const

export type BrandSlot = (typeof BRAND_SLOTS)[number]

/** The PATCH that points a slot at a picture, or at nothing. */
export function slotPatch(slot: BrandSlot, mediaId: string | null): StorePatch {
  return { [slot.field]: mediaId } as StorePatch
}

export const slotMediaId = (s: StoreSettings, slot: BrandSlot): string | null => s[slot.field]
