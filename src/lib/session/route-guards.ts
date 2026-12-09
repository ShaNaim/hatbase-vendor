/** Checks shared by the shopper proxy and the staff handler: what a raw path and its parts may look like. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** One decoded path segment: letters, digits and `._-` only (`invoice.pdf` is one). */
export const SEGMENT = /^[A-Za-z0-9._-]{1,64}$/

/** A path that tries to be more than one plain segment sequence, judged on the raw URL path. */
export function hasPathTrick(rawPathname: string): boolean {
  return (
    /%(?:2f|5c|00|2e)/i.test(rawPathname) ||
    /\/\.{1,2}(?:\/|$)/.test(rawPathname) ||
    /\/\//.test(rawPathname) ||
    rawPathname.includes('\\')
  )
}

/** The key must look like one we make (a UUID) or a similar short token. */
export const IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,128}$/
