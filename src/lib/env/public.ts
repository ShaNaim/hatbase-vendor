import { z } from 'zod'
import { optionalString, parseEnv, urlString } from './shared'

const schema = z.object({
  NEXT_PUBLIC_HAATBASE_API_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    urlString('NEXT_PUBLIC_HAATBASE_API_URL').default('http://localhost:4000'),
  ),
  // Optional: the access request (Phase 2) happens before any keys exist.
  NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY: optionalString(
    z
      .string()
      .startsWith('pk_', { error: 'NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY must start with "pk_"' }),
  ),
  NEXT_PUBLIC_SITE_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    urlString('NEXT_PUBLIC_SITE_URL').default('http://localhost:3000'),
  ),
})

export type PublicEnv = {
  apiUrl: string
  publishableKey: string | undefined
  siteUrl: string
}

/** Pure parser, exported for tests. Strips a trailing slash from URLs. */
export function parsePublicEnv(raw: Record<string, string | undefined>): PublicEnv {
  const env = parseEnv(schema, raw)
  return {
    apiUrl: env.NEXT_PUBLIC_HAATBASE_API_URL.replace(/\/+$/, ''),
    publishableKey: env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY,
    siteUrl: env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, ''),
  }
}

// Each NEXT_PUBLIC_* variable must be written out in full so Next can inline it
// into the browser bundle; `process.env` itself is empty in the browser.
export const publicEnv: PublicEnv = parsePublicEnv({
  NEXT_PUBLIC_HAATBASE_API_URL: process.env.NEXT_PUBLIC_HAATBASE_API_URL,
  NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
})
