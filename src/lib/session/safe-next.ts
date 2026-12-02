const FALLBACK = '/admin'

/**
 * Returns `raw` only when it is a path on this site under `/admin`, otherwise
 * the fallback. Used for the `next` parameter of login and refresh, so neither
 * can send someone to another site (`//evil.example`, `/\evil.example`,
 * `/admin/../x`, encoded versions of those) or to a handler (`/admin/api/*`).
 */
export function safeNext(raw: unknown, fallback: string = FALLBACK): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2000) return fallback
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback
  // Backslashes and control characters: browsers treat `\` like `/`, and the URL parser drops tabs and newlines.
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return fallback
  // Encoded slashes, backslashes and NULs have no place in an admin path.
  if (/%(?:2f|5c|00)/i.test(raw)) return fallback
  let url: URL
  try {
    url = new URL(raw, 'http://placeholder.invalid')
  } catch {
    return fallback
  }
  if (url.origin !== 'http://placeholder.invalid') return fallback
  const { pathname } = url
  const underAdmin = pathname === '/admin' || pathname.startsWith('/admin/')
  const isHandler = pathname === '/admin/api' || pathname.startsWith('/admin/api/')
  if (!underAdmin || isHandler) return fallback
  return pathname + url.search
}
