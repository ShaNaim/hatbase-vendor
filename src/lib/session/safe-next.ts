const FALLBACK = '/admin'

const PLACEHOLDER = 'http://placeholder.invalid'

/**
 * The checks every redirect target must pass, staff or customer: a plain path on
 * this site with no way to reach another one (`//evil.example`, `/\evil.example`,
 * encoded slashes, control characters, tabs and newlines the URL parser would drop).
 * Returns the parsed URL, or null.
 */
export function parseLocalPath(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2000) return null
  if (!raw.startsWith('/') || raw.startsWith('//')) return null
  // Backslashes and control characters: browsers treat `\` like `/`, and the URL parser drops tabs and newlines.
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null
  // Encoded slashes, backslashes and NULs have no place in a redirect path.
  if (/%(?:2f|5c|00)/i.test(raw)) return null
  let url: URL
  try {
    url = new URL(raw, PLACEHOLDER)
  } catch {
    return null
  }
  return url.origin === PLACEHOLDER ? url : null
}

/**
 * Returns `raw` only when it is a path on this site under `/admin`, otherwise
 * the fallback. Used for the `next` parameter of login and refresh, so neither
 * can send someone to another site (`//evil.example`, `/\evil.example`,
 * `/admin/../x`, encoded versions of those) or to a handler (`/admin/api/*`).
 */
export function safeNext(raw: unknown, fallback: string = FALLBACK): string {
  const url = parseLocalPath(raw)
  if (!url) return fallback
  const { pathname } = url
  const underAdmin = pathname === '/admin' || pathname.startsWith('/admin/')
  const isHandler = pathname === '/admin/api' || pathname.startsWith('/admin/api/')
  if (!underAdmin || isHandler) return fallback
  return pathname + url.search
}
