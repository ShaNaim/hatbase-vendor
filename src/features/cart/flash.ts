import type { CheckoutLine } from './errors'

/**
 * Why checkout sent the shopper back to the cart. Kept in sessionStorage for one
 * read, so the cart page can say what changed (the cart itself carries the warnings).
 */
export type CheckoutFlash = { key: string; lines: CheckoutLine[] }

const SLOT = 'haatbase.checkout-flash'

export function saveCheckoutFlash(flash: CheckoutFlash): void {
  try {
    sessionStorage.setItem(SLOT, JSON.stringify(flash))
  } catch {
    // Not saved: the cart still shows each line's own warning.
  }
}

export function takeCheckoutFlash(): CheckoutFlash | null {
  try {
    const raw = sessionStorage.getItem(SLOT)
    sessionStorage.removeItem(SLOT)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<CheckoutFlash>
    if (typeof v.key === 'string' && Array.isArray(v.lines)) return v as CheckoutFlash
  } catch {
    // Unreadable.
  }
  return null
}
