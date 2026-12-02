import type { Locale } from '@/i18n/routing'

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const

/** Swaps 0-9 for Bengali digits in `bn`; leaves everything else alone. */
export function localiseDigits(text: string, locale: Locale): string {
  if (locale !== 'bn') return text
  return text.replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] as string)
}

/** 1250000 -> "12,50,000": the last three digits, then groups of two. */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return `${head},${digits.slice(-3)}`
}

/**
 * Formats an amount of integer paisa as taka: `৳1,250`, `৳1,250.50`, `৳1,25,000`.
 * Bengali digits in `bn`. All arithmetic is on integers (BigInt), never floats.
 * Throws on a non-integer or non-finite number: that is a bug upstream.
 */
export function formatBdt(paisa: number | bigint, locale: Locale): string {
  if (typeof paisa === 'number' && !Number.isSafeInteger(paisa)) {
    throw new RangeError('formatBdt expects an integer number of paisa')
  }
  const value = BigInt(paisa)
  const negative = value < 0n
  const abs = negative ? -value : value
  const taka = abs / 100n
  const poisha = abs % 100n

  let text = `৳${groupIndian(taka.toString())}`
  if (poisha !== 0n) text += `.${poisha.toString().padStart(2, '0')}`
  if (negative) text = `-${text}`
  return localiseDigits(text, locale)
}

const INTL_LOCALE: Record<Locale, string> = { en: 'en-GB', bn: 'bn-BD' }

/** Shop times are Bangladesh time, whatever zone the server or browser is in. */
const TIME_ZONE = 'Asia/Dhaka'

export function formatDate(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: TIME_ZONE,
    numberingSystem: locale === 'bn' ? 'beng' : 'latn',
    ...options,
  }).format(date)
}

export function formatDateTime(value: Date | string | number, locale: Locale): string {
  return formatDate(value, locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

/** Plain integers (quantities, counts) in the locale's digits. */
export function formatInteger(value: number, locale: Locale): string {
  if (!Number.isSafeInteger(value)) throw new RangeError('formatInteger expects an integer')
  const negative = value < 0
  const text = groupIndian(String(Math.abs(value)))
  return localiseDigits(negative ? `-${text}` : text, locale)
}
