/**
 * `pnpm test-recipient`: in test mode the API sends customer-facing messages
 * (the cash-on-delivery code, order emails) only to the store's staff and to
 * VERIFIED test recipients. Add yours here, then verify it with the code that
 * arrives. Uses the secret test key.
 */
import { parseArgs } from 'node:util'
import { HaatbaseError, unwrap } from '../src/lib/haatbase/errors'
import { createSecretClient } from '../src/lib/haatbase/secret-client'
import { apiUrlFromEnv, envValue, loadEnvFiles } from './lib/cli-env'
import { checkSecretKey } from './seed-catalog'

export const HELP = `Usage:
  pnpm test-recipient add --email you@example.com
  pnpm test-recipient add --whatsapp +8801712345678
  pnpm test-recipient verify --email you@example.com --code 123456
  pnpm test-recipient verify --whatsapp +8801712345678 --code 123456
  pnpm test-recipient list

"add" sends a 6-digit code (valid 10 minutes) to that address. "verify" confirms it.
In local development the email arrives in Mailpit at http://localhost:8025.
Adding an unverified address again sends a new code (once a minute).
Needs HAATBASE_SECRET_KEY (sk_test_) in .env.local.
`

export type Command =
  | { name: 'add'; channel: 'email' | 'whatsapp'; address: string }
  | { name: 'verify'; channel: 'email' | 'whatsapp'; address: string; code: string }
  | { name: 'list' }
  | { name: 'help' }

export function parseCommand(argv: string[]): Command {
  const [sub, ...rest] = argv
  if (!sub || sub === '--help' || sub === '-h' || sub === 'help') return { name: 'help' }
  const { values } = parseArgs({
    args: rest,
    options: { email: { type: 'string' }, whatsapp: { type: 'string' }, code: { type: 'string' } },
    strict: true,
  })
  if (sub === 'list') return { name: 'list' }
  if (sub !== 'add' && sub !== 'verify')
    throw new Error(`Unknown command "${sub}". Use add, verify or list.`)
  if (Boolean(values.email) === Boolean(values.whatsapp))
    throw new Error('Give exactly one of --email or --whatsapp.')
  const channel = values.email ? 'email' : 'whatsapp'
  const address = (values.email ?? values.whatsapp) as string
  if (channel === 'whatsapp' && !/^\+[1-9]\d{6,14}$/.test(address))
    throw new Error('A WhatsApp number must have the country code, for example +8801712345678.')
  if (sub === 'add') return { name: 'add', channel, address }
  if (!values.code || !/^\d{6}$/.test(values.code))
    throw new Error('Give the 6-digit code with --code.')
  return { name: 'verify', channel, address, code: values.code }
}

/** A sentence for each failure a person can fix. */
export function explainError(error: HaatbaseError): string {
  if (error.status === 403)
    return `The API refused this with a secret key (${error.code}). Add the recipient in the store admin instead. (Logged in API_FEEDBACK.md.)`
  switch (error.code) {
    case 'RECIPIENT_EXISTS':
      return 'That address is already a verified test recipient. Nothing to do.'
    case 'RECIPIENT_LIMIT':
      return 'A store can have 10 test recipients. Remove one in the store admin first.'
    case 'CODE_INVALID':
      return 'That code is wrong or has expired (codes last 10 minutes). Run "add" again for a new one.'
    case 'CODE_ATTEMPTS_EXCEEDED':
      return 'Too many wrong codes. Run "add" again with the same address to get a new code.'
  }
  if (error.status === 429)
    return `Too many requests. Wait ${error.retryAfter ?? 60} seconds and try again.`
  if (error.code === HaatbaseError.NETWORK) return 'Could not reach the API. Is it running?'
  return `${error.status} ${error.code}: ${error.message}`
}

type Recipient = { id: string; channel: string; address: string; verified: boolean }

async function main() {
  let command: Command
  try {
    command = parseCommand(process.argv.slice(2))
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${HELP}`)
    process.exit(2)
  }
  if (command.name === 'help') return console.log(HELP)
  loadEnvFiles()
  const key = envValue('HAATBASE_SECRET_KEY')
  const bad = checkSecretKey(key)
  if (bad) {
    console.error(bad)
    process.exit(2)
  }
  const client = createSecretClient({ apiUrl: apiUrlFromEnv(), secretKey: key })
  const header = { 'haatbase-env': 'test' as const }
  try {
    if (command.name === 'list' || command.name === 'verify') {
      const r = await unwrap(
        client.GET('/v1/admin/notifications/test-recipients', { params: { header } }),
      )
      const rows = r.data as Recipient[]
      if (command.name === 'list') {
        if (rows.length === 0) console.log('No test recipients yet.')
        for (const x of rows)
          console.log(
            `${x.verified ? 'verified  ' : 'unverified'}  ${x.channel.padEnd(8)}  ${x.address}`,
          )
        return
      }
      const match = rows.find(
        (x) =>
          x.channel === command.channel &&
          x.address.toLowerCase() === command.address.toLowerCase(),
      )
      if (!match) throw new Error('No such recipient. Run "add" first.')
      const done = await unwrap(
        client.POST('/v1/admin/notifications/test-recipients/{id}/verify', {
          params: { path: { id: match.id }, header },
          body: { code: command.code },
        }),
      )
      console.log(`Verified: ${done.data.address}. Test-mode messages can now reach it.`)
      return
    }
    const added = await unwrap(
      client.POST('/v1/admin/notifications/test-recipients', {
        params: { header },
        body: { channel: command.channel, address: command.address },
      }),
    )
    console.log(
      `Added ${added.data.address}. A 6-digit code was sent${command.channel === 'email' ? ' (Mailpit: http://localhost:8025)' : ' on WhatsApp'}.`,
    )
    console.log(
      `Next: pnpm test-recipient verify --${command.channel} ${command.address} --code <code>`,
    )
  } catch (error) {
    if (error instanceof HaatbaseError) {
      const text = explainError(error)
      // Already verified is the goal reached, not a failure.
      console[error.code === 'RECIPIENT_EXISTS' ? 'log' : 'error'](text)
      process.exit(error.code === 'RECIPIENT_EXISTS' ? 0 : 1)
    }
    console.error((error as Error).message)
    process.exit(1)
  }
}

if (process.argv[1]?.endsWith('test-recipient.ts')) void main()
