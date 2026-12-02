import { existsSync } from 'node:fs'

/** Fails early, in plain words, when the real API or the key is not there. */
export default async function globalSetup() {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const key = process.env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY
  const api = (process.env.NEXT_PUBLIC_HAATBASE_API_URL || 'http://localhost:4000').replace(
    /\/+$/,
    '',
  )
  if (!key) {
    throw new Error(
      'e2e needs .env.local with NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY (a pk_test_ key of a seeded store; see the README, "The vendor journey"). Nothing was run.',
    )
  }
  let status: number
  try {
    status = (await fetch(`${api}/v1/store/info`, { headers: { 'X-Haatbase-Key': key } })).status
  } catch {
    throw new Error(
      `e2e needs the Haatbase API at ${api} (start it with "pnpm dev" in haatbase-api) and a seeded store ("pnpm seed:catalog"). It is not reachable. Nothing was run.`,
    )
  }
  if (status !== 200) {
    throw new Error(
      `The API at ${api} answered ${status} for the publishable key in .env.local. Check the key. Nothing was run.`,
    )
  }
}
