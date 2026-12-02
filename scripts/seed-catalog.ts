/**
 * `pnpm seed:catalog`: fills the TEST environment of the store with a demo
 * catalogue through the admin API, using the secret test key. Safe to re-run.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { allImageSpecs } from './catalog/images'
import { IMAGE_DIR, writeImages } from './make-images'
import { createSeedApi } from './lib/seed-api'
import { apiUrlFromEnv, envValue, loadEnvFiles } from './lib/cli-env'
import { catalogImageFiles, runSeed } from './lib/seed'
import { retrying } from './lib/seed-logic'

export const HELP = `Usage: pnpm seed:catalog [options]

Creates categories, collections, about 25 products with variants and images,
store settings, pages, shipping zones and a coupon in the TEST environment.
Run it again any time: it matches by slug, code or name and skips what exists.

Needs HAATBASE_SECRET_KEY (an sk_test_ key) in .env.local, and the API and its
worker running (the worker processes the uploaded images).

Options:
  --force        Overwrite store sections that already have values.
  --no-images    Do not draw or upload images.
  -h, --help     Show this help.

Exit code is 1 when anything failed. A plan limit is reported but is not a failure.
`

/** Refuses anything that is not a test secret key. Exported for tests. */
export function checkSecretKey(key: string | undefined): string | null {
  if (!key)
    return 'HAATBASE_SECRET_KEY is not set. Reveal your test secret key at /admin/developers and put it in .env.local.'
  if (!key.startsWith('sk_test_'))
    return key.startsWith('sk_live_')
      ? 'HAATBASE_SECRET_KEY is a LIVE key. The seed only writes test data and refuses live keys.'
      : 'HAATBASE_SECRET_KEY must start with sk_test_.'
  return null
}

async function main() {
  const { values } = parseArgs({
    options: {
      force: { type: 'boolean' },
      'no-images': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
  })
  if (values.help) return console.log(HELP)
  loadEnvFiles()
  const key = envValue('HAATBASE_SECRET_KEY')
  const bad = checkSecretKey(key)
  if (bad) {
    console.error(bad)
    process.exit(2)
  }
  const apiUrl = apiUrlFromEnv()
  const log = (m: string) => console.log(m)
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
  console.log(`Seeding ${apiUrl} (test environment)`)

  if (!values['no-images']) {
    const files = await writeImages(allImageSpecs())
    log(`Drew ${files.length} images in ${IMAGE_DIR}`)
  }
  const api = retrying(createSeedApi(apiUrl, key as string), { sleep, onWait: log })
  const summary = await runSeed(api, {
    force: Boolean(values.force),
    skipImages: Boolean(values['no-images']),
    log,
    sleep,
    now: Date.now,
    readImage: async (file) => new Uint8Array(await readFile(path.join(IMAGE_DIR, file))),
    imageFiles: catalogImageFiles(),
  })
  console.log(summary.format())
  if (summary.createdNothing && !summary.hasFailures)
    console.log('\nNothing to create: the store already has everything.')
  process.exit(summary.hasFailures ? 1 : 0)
}

if (process.argv[1]?.endsWith('seed-catalog.ts')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
