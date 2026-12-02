const BENGALI_ZERO = 0x09e6

/** Bengali digits (০-৯) to 0-9; anything else is left alone. */
export function toAsciiDigits(text: string): string {
  return text.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - BENGALI_ZERO))
}

export type PhoneResult = { ok: true; e164: string } | { ok: false }

/**
 * Turns what a shopper types into E.164. Accepts Bengali digits, spaces, dashes and
 * brackets, and the local forms: 01712345678, 8801712345678, +8801712345678,
 * 008801712345678. A Bangladesh mobile is 01, one of 3-9, then 8 digits. Another
 * country's number is accepted only with a leading + and 8-15 digits.
 */
export function normalisePhone(input: string): PhoneResult {
  let s = toAsciiDigits(input).replace(/[\s\-().]/g, '')
  if (s === '') return { ok: false }
  const plus = s.startsWith('+')
  if (plus) s = s.slice(1)
  if (!/^\d+$/.test(s)) return { ok: false }
  if (!plus && s.startsWith('00')) s = s.slice(2)
  else if (!plus && s.startsWith('0')) s = `880${s.slice(1)}`
  else if (!plus && !s.startsWith('880')) return { ok: false }
  if (s.startsWith('880')) {
    return /^8801[3-9]\d{8}$/.test(s) ? { ok: true, e164: `+${s}` } : { ok: false }
  }
  if (!plus) return { ok: false }
  return /^[1-9]\d{7,14}$/.test(s) ? { ok: true, e164: `+${s}` } : { ok: false }
}

/** A six-digit code typed with Bengali digits or spaces becomes plain digits; else null. */
export function normaliseCode(input: string): string | null {
  const s = toAsciiDigits(input).replace(/[\s-]/g, '')
  return /^\d{6}$/.test(s) ? s : null
}
