/**
 * `pnpm request-access`: submits Mati & Moni's access request to the Haatbase
 * API, the same request the /get-started page sends. See --help.
 */
import { parseArgs } from 'node:util'
import {
  createAccessRequestSchema,
  type AccessRequestPayload,
} from '../src/lib/access-request/schema'
import { submitAccessRequest, type SubmitResult } from '../src/lib/access-request/submit'
import { createAnonymousClient } from '../src/lib/haatbase/public'
import { BRAND } from './catalog/brand'
import { apiUrlFromEnv, envValue, loadEnvFiles, type Env } from './lib/cli-env'

export const HELP = `Usage: pnpm request-access [options]

Sends Mati & Moni's access request (made-up details) to POST /v1/public/access-requests.

Options:
  --email <address>      Applicant email (or REQUEST_ACCESS_EMAIL). Default: ${BRAND.email}
  --plan <slug>          Plan to ask for (or REQUEST_ACCESS_PLAN). Default: ${BRAND.plan}
                         Use --plan none to send no plan.
  --business <name>      Business name. Default: ${BRAND.name}
  -h, --help             Show this help.

The API address comes from NEXT_PUBLIC_HAATBASE_API_URL in .env.local
(default http://localhost:4000). The API allows 5 requests an hour per IP.
`

export type CliOptions = { email?: string; plan?: string; business?: string; help?: boolean }

export function parseCli(argv: string[]): CliOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      email: { type: 'string' },
      plan: { type: 'string' },
      business: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
  })
  return values
}

/** The request body: Mati & Moni's details with the overrides applied, validated with the page's schema. */
export function buildPayload(options: CliOptions, env: Env = process.env): AccessRequestPayload {
  const plan = options.plan ?? envValue('REQUEST_ACCESS_PLAN', env) ?? BRAND.plan
  return createAccessRequestSchema().parse({
    businessName: options.business ?? BRAND.name,
    contactName: BRAND.contactName,
    email: options.email ?? envValue('REQUEST_ACCESS_EMAIL', env) ?? BRAND.email,
    phone: BRAND.phone,
    whatsapp: BRAND.whatsapp,
    website: BRAND.website,
    intendedUse: BRAND.intendedUse,
    expectedProductCount: BRAND.expectedProductCount,
    planSlug: plan === 'none' ? undefined : plan,
  })
}

export function describeResult(
  result: SubmitResult,
  email: string,
): { ok: boolean; lines: string[] } {
  switch (result.status) {
    case 'received':
      return {
        ok: true,
        lines: [
          `Request received for ${email}.`,
          '',
          'Next steps:',
          '  1. Open the verification email and click the link.',
          '     Local development: Mailpit at http://localhost:8025.',
          '  2. A Haatbase admin approves the request in haatbase-console (choose the Growth plan).',
          '  3. Open the invite email, set a password, then sign in at http://localhost:3000/admin.',
          '  4. Reveal the TEST keys on the Developers page and put them in .env.local.',
          '  5. pnpm seed:catalog',
          '',
          'The API answers "received" for any address, so this does not prove the address is new.',
        ],
      }
    case 'invalid':
      return {
        ok: false,
        lines: [
          'The API rejected the request:',
          ...Object.entries(result.fields).map(([f, m]) => `  - ${f}: ${m}`),
          ...(result.general ? [`  - ${result.general}`] : []),
        ],
      }
    case 'rate_limited':
      return {
        ok: false,
        lines: [
          `Too many requests (the API allows 5 an hour per IP). ${
            result.retryAfter
              ? `Try again in about ${Math.ceil(result.retryAfter / 60)} minutes.`
              : 'Try again later.'
          }`,
        ],
      }
    case 'network':
      return {
        ok: false,
        lines: [
          'Could not reach the API. Is it running, and is NEXT_PUBLIC_HAATBASE_API_URL right?',
        ],
      }
    case 'error':
      return {
        ok: false,
        lines: [
          `The API answered with an error: ${result.message}`,
          ...(result.requestId ? [`Request id: ${result.requestId}`] : []),
        ],
      }
  }
}

async function main() {
  let options: CliOptions
  try {
    options = parseCli(process.argv.slice(2))
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${HELP}`)
    process.exit(2)
  }
  if (options.help) {
    console.log(HELP)
    return
  }
  loadEnvFiles()
  let payload: AccessRequestPayload
  try {
    payload = buildPayload(options)
  } catch (error) {
    console.error(`Invalid details: ${(error as Error).message}`)
    process.exit(2)
  }
  const result = await submitAccessRequest(payload, createAnonymousClient(apiUrlFromEnv()))
  const { ok, lines } = describeResult(result, payload.email)
  for (const line of lines) (ok ? console.log : console.error)(line)
  if (!ok) process.exit(1)
}

// Run only as a script, not when a test imports the helpers.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) void main()
