/** Shape of an item of `GET /v1/admin/api-keys` (only what the page uses). */
export type ApiKeyRow = {
  id: string
  type: 'publishable' | 'secret'
  env: 'test' | 'live'
  name: string
  prefix: string
  status: 'active' | 'expiring' | 'revoked'
  scopes: string[] | null
  allowedOrigins: string[]
  expiresAt: string | null
  lastUsedAt: string | null
  createdAt: string
  /** Only present for publishable keys. */
  key?: string
}

/**
 * Reveal is offered for an active TEST secret key and nothing else. The API
 * already refuses live secret keys (`409 KEY_NOT_REVEALABLE`) and the handler
 * checks this too; the button follows the same rule so it is never shown to fail.
 */
export function canReveal(key: Pick<ApiKeyRow, 'type' | 'env' | 'status'>): boolean {
  return key.type === 'secret' && key.env === 'test' && key.status === 'active'
}

/** Masks a key for display: the prefix stays, the rest is dots. */
export function maskKey(prefix: string): string {
  return `${prefix}${'•'.repeat(24)}`
}

/** The `.env.local` lines a vendor needs, from a revealed secret and a publishable key. */
export function envSnippet(opts: { secretKey?: string; publishableKey?: string }): string {
  const lines: string[] = []
  if (opts.publishableKey) lines.push(`NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY=${opts.publishableKey}`)
  if (opts.secretKey) lines.push(`HAATBASE_SECRET_KEY=${opts.secretKey}`)
  return lines.join('\n')
}
