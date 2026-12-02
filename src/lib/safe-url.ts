/**
 * Links that come from the API are shown only when they are plain http(s)
 * addresses. Anything else (javascript:, data:, mailto: in a "website" field)
 * is dropped, so a bad value in the store settings cannot become a script link.
 */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.length > 2048) return null
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password || !url.hostname) return null
  return url.href
}

/** Digits only, for `https://wa.me/<digits>`. Needs 8 to 15 digits (E.164). */
export function whatsappLink(number: unknown): string | null {
  if (typeof number !== 'string') return null
  if (!/^\+?[\d\s()-]{8,25}$/.test(number.trim())) return null
  const digits = number.replace(/\D/g, '')
  return digits.length >= 8 && digits.length <= 15 ? `https://wa.me/${digits}` : null
}

/** A `tel:` link for a phone number written the usual ways; null for anything odd. */
export function telLink(number: unknown): string | null {
  if (typeof number !== 'string') return null
  const trimmed = number.trim()
  if (!/^\+?[\d\s()-]{5,25}$/.test(trimmed)) return null
  return `tel:${trimmed.replace(/[^\d+]/g, '')}`
}

export function mailtoLink(email: unknown): string | null {
  if (typeof email !== 'string') return null
  const trimmed = email.trim()
  return /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(trimmed)
    ? `mailto:${trimmed}`
    : null
}
