import { describe, expect, it } from 'vitest'
import { checkFile } from './upload'
import { BRAND_SLOTS, slotMediaId, slotPatch } from './branding'
import { storeSettings } from '@/test/settings-fixtures'

describe('branding slots', () => {
  it('has the four store fields and patches only the one it names', () => {
    expect(BRAND_SLOTS.map((s) => s.field)).toEqual([
      'logoMediaId',
      'faviconMediaId',
      'bannerMediaId',
      'ogMediaId',
    ])
    expect(slotPatch(BRAND_SLOTS[2], 'abc')).toEqual({ bannerMediaId: 'abc' })
    expect(slotPatch(BRAND_SLOTS[0], null)).toEqual({ logoMediaId: null })
  })

  it('reads the current picture of a slot', () => {
    expect(slotMediaId(storeSettings({ ogMediaId: 'x' }), BRAND_SLOTS[3])).toBe('x')
    expect(slotMediaId(storeSettings(), BRAND_SLOTS[0])).toBeNull()
  })

  it('takes pictures of the store_asset purpose, and not other files', () => {
    const png = { name: 'a.png', type: 'image/png', size: 1000 }
    expect(checkFile(png, 'store_asset')).toBeNull()
    expect(checkFile({ ...png, type: 'text/csv' }, 'store_asset')).toMatch(/picture/)
    expect(checkFile({ ...png, size: 11 * 1024 * 1024 }, 'store_asset')).toMatch(/too large/)
  })
})
