export type OriginContext = {
  /** NEXT_PUBLIC_SITE_URL */
  siteUrl: string
  /** The request's own `Host` header, trusted only in development. */
  host: string | null
  development: boolean
}

/** The origins a browser may legitimately send from. */
export function allowedOrigins(ctx: OriginContext): string[] {
  const origins = [new URL(ctx.siteUrl).origin]
  if (ctx.development && ctx.host) {
    origins.push(`http://${ctx.host}`, `https://${ctx.host}`)
  }
  return origins
}

/**
 * CSRF check for every non-GET handler: the `Origin` header must be this
 * site's own. A missing Origin is rejected (browsers always send it on
 * cross-site POSTs and on same-site fetch POSTs; a script without one is not a
 * browser we want to serve).
 */
export function isAllowedOrigin(origin: string | null, ctx: OriginContext): boolean {
  if (!origin || origin === 'null') return false
  return allowedOrigins(ctx).includes(origin)
}

/** Where redirects should point: the configured site in production, the request's host in development. */
export function ownOrigin(ctx: OriginContext, requestOrigin: string): string {
  return ctx.development ? requestOrigin : new URL(ctx.siteUrl).origin
}
