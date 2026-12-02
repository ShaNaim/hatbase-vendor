/**
 * Post-build guard: fails if the browser bundle (.next/static) contains a
 * secret API key. Runs as part of `pnpm build`.
 *
 * It looks for key-shaped strings (`sk_test_` / `sk_live_` followed by at least
 * 10 key characters, so the bare validation prefix is fine) and for the actual
 * value of HAATBASE_SECRET_KEY. It never prints what it found.
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const KEY_SHAPE = /sk_(?:test|live)_[A-Za-z0-9_-]{10,}/

export type Finding = { file: string; reason: 'key-shaped string' | 'HAATBASE_SECRET_KEY value' }

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else yield full
  }
}

export async function scanBundle(dir: string, secretValue?: string): Promise<Finding[]> {
  const findings: Finding[] = []
  const secret = secretValue && secretValue.length >= 8 ? secretValue : undefined
  for await (const file of walk(dir)) {
    const text = await readFile(file, 'utf8')
    if (KEY_SHAPE.test(text)) findings.push({ file, reason: 'key-shaped string' })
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
  const dir = path.resolve(process.cwd(), '.next', 'static')
  const findings = await scanBundle(dir, process.env.HAATBASE_SECRET_KEY)
  if (findings.length > 0) {
    console.error('A secret API key is present in the browser bundle:')
    for (const f of findings)
      console.error(`  ${path.relative(process.cwd(), f.file)}: ${f.reason}`)
    console.error('Secret keys belong in server code only. Do not use NEXT_PUBLIC_ for them.')
    process.exit(1)
  }
  console.log('check-bundle: no secret keys in .next/static')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
