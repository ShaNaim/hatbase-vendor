export type Env = Record<string, string | undefined>

import { existsSync } from 'node:fs'

/** Loads `.env.local` (then `.env`) into process.env without overriding what is already set. */
export function loadEnvFiles(): void {
  for (const name of ['.env.local', '.env']) {
    if (existsSync(name)) process.loadEnvFile(name)
  }
}

/** Empty counts as unset, like the app's own env handling. */
export function envValue(name: string, env: Env = process.env): string | undefined {
  const v = env[name]?.trim()
  return v ? v : undefined
}

export function apiUrlFromEnv(env: Env = process.env): string {
  return (envValue('NEXT_PUBLIC_HAATBASE_API_URL', env) ?? 'http://localhost:4000').replace(
    /\/+$/,
    '',
  )
}
