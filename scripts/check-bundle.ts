/**
 * Post-build guard: fails if anything the build would send to a browser contains
 * a secret API key or a webhook signing secret: the bundle (.next/static) and prerendered pages (the HTML
 * and RSC files in .next/server, whose server code is left out on purpose).
 * Runs as part of `pnpm build`.
 *
 * It looks for key-shaped strings (`sk_test_` / `sk_live_` followed by at least
 * 10 key characters, so the bare validation prefix is fine) and for the actual
 * value of HAATBASE_SECRET_KEY. It never prints what it found.
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const KEY_SHAPE = /sk_(?:test|live)_[A-Za-z0-9_-]{10,}/
/** A webhook signing secret (`whsec_...`) is as server-only as a secret key. */
const WEBHOOK_SECRET_SHAPE = /whsec_[A-Za-z0-9_-]{10,}/

export type Finding = {
  file: string
  reason: 'key-shaped string' | 'webhook secret' | 'HAATBASE_SECRET_KEY value'
}

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else yield full
  }
}

/** Prerendered output; the .js files next to it are server code. */
export const isPrerendered = (file: string) => /\.(?:html|rsc|body|meta)$/.test(file)

export async function scanBundle(
  dir: string,
  secretValue?: string,
  include: (file: string) => boolean = () => true,
): Promise<Finding[]> {
  const findings: Finding[] = []
  const secret = secretValue && secretValue.length >= 8 ? secretValue : undefined
  for await (const file of walk(dir)) {
    if (!include(file)) continue
    const text = await readFile(file, 'utf8')
    if (KEY_SHAPE.test(text)) findings.push({ file, reason: 'key-shaped string' })
    if (WEBHOOK_SECRET_SHAPE.test(text)) findings.push({ file, reason: 'webhook secret' })
    if (secret && text.includes(secret))
      findings.push({ file, reason: 'HAATBASE_SECRET_KEY value' })
  }
  return findings
}

function loadEnvFiles() {
  for (const name of ['.env.local', '.env']) {
    try {
      process.loadEnvFile(name) // does not override variables that are already set
    } catch {
      // file not present
    }
  }
}

async function main() {
  loadEnvFiles()
  const next = path.resolve(process.cwd(), '.next')
  const secret = process.env.HAATBASE_SECRET_KEY
  const findings = [
    ...(await scanBundle(path.join(next, 'static'), secret)),
    ...(await scanBundle(path.join(next, 'server', 'app'), secret, isPrerendered)),
  ]
  if (findings.length > 0) {
    console.error('A secret (API key or webhook secret) is present in files sent to the browser:')
    for (const f of findings)
      console.error(`  ${path.relative(process.cwd(), f.file)}: ${f.reason}`)
    console.error('Secrets belong in server code only. Do not use NEXT_PUBLIC_ for them.')
    process.exit(1)
  }
  console.log('check-bundle: no secret keys in the bundle or prerendered pages')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
