import 'server-only'
import { z } from 'zod'
import { optionalString, parseEnv } from './shared'

const schema = z.object({
  // Optional: keys do not exist until the vendor is approved (Phase 2).
  // The demo only ever uses test keys. The API also issues `sk_live_` keys; this
  // check is deliberately stricter so a live key cannot be pasted in by mistake.
  HAATBASE_SECRET_KEY: optionalString(
    z.string().startsWith('sk_test_', { error: 'HAATBASE_SECRET_KEY must start with "sk_test_"' }),
  ),
  // Signing secret(s) of the webhook endpoint made in Developers. A comma-separated list lets a
  // rotation overlap: the old and the new secret both work until the old one is removed.
  HAATBASE_WEBHOOK_SECRET: z.preprocess(
    (v) =>
      typeof v === 'string'
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    z.array(
      z.string().startsWith('whsec_', {
        error: 'HAATBASE_WEBHOOK_SECRET must start with "whsec_" (several may be comma-separated)',
      }),
    ),
  ),
})

export type ServerEnv = { secretKey: string | undefined; webhookSecrets: string[] }

/** Pure parser, exported for tests. */
export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const env = parseEnv(schema, raw)
  return { secretKey: env.HAATBASE_SECRET_KEY, webhookSecrets: env.HAATBASE_WEBHOOK_SECRET }
}

export const serverEnv: ServerEnv = parseServerEnv({
  HAATBASE_SECRET_KEY: process.env.HAATBASE_SECRET_KEY,
  HAATBASE_WEBHOOK_SECRET: process.env.HAATBASE_WEBHOOK_SECRET,
})
