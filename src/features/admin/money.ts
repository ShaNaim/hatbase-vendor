/**
 * Money in the panel is integer paisa. Staff type taka (`1,250.50`); these two functions are the
 * only way between the two, and they work on digits as text, never on floats.
 */
const MAX_TAKA_DIGITS = 9

/**
 * "1250", "1,250.5", "৳ 1250.50" -> paisa as an integer. Returns null for anything else: empty,
 * negative, a third decimal place, letters, more than nine digits of taka.
 */
export function parsePaisa(input: string): number | null {
  const text = input.replace(/[\s৳,]/g, '')
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text)
  if (!m || (m[1] as string).length > MAX_TAKA_DIGITS) return null
  const taka = Number(m[1])
  const poisha = Number((m[2] ?? '').padEnd(2, '0') || '0')
  return taka * 100 + poisha
}

/** Paisa -> what a text box holds: `125000` is "1250", `125050` is "1250.50". No grouping. */
export function paisaToInput(paisa: number | null | undefined): string {
  if (paisa === null || paisa === undefined) return ''
  if (!Number.isSafeInteger(paisa) || paisa < 0)
    throw new RangeError('paisa must be a whole number')
  const taka = Math.trunc(paisa / 100)
  const poisha = paisa % 100
  return poisha === 0 ? String(taka) : `${taka}.${String(poisha).padStart(2, '0')}`
}

/** A whole number from a text box ("12", " 7 "), or null. Used for stock, thresholds and grams. */
export function parseCount(input: string, max = 1_000_000_000): number | null {
  const text = input.trim()
  if (!/^\d{1,10}$/.test(text)) return null
  const n = Number(text)
  return n <= max ? n : null
}

/** A signed whole number ("-3", "+5", "12"), for stock changes. */
export function parseSignedCount(input: string, max = 1_000_000_000): number | null {
  const text = input.trim()
  const m = /^([+-]?)(\d{1,10})$/.exec(text)
  if (!m) return null
  const n = Number(m[2])
  return n <= max ? (m[1] === '-' ? -n : n) : null
}
