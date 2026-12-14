/**
 * `pnpm webhook:send <event> [slug] [--url <site>]`
 *
 * Signs a sample event with HAATBASE_WEBHOOK_SECRET and POSTs it to this site's receiver
 * (`/api/webhooks/haatbase` on NEXT_PUBLIC_SITE_URL, or --url). For local testing: the API
 * refuses to deliver to a local address, so a real delivery cannot reach a dev server.
 * It prints what it sent and the answer, never the secret.
 */
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { loadEnvFiles } from './lib/cli-env'
import { signatureHeader } from '../src/lib/webhooks/signature'

export const EVENTS = ['product.created', 'product.updated', 'product.deleted', 'stock.low', 'ping']

export type Sample = { id: string; type: string; createdAt: string; env: 'test'; data: unknown }

/** A made-up event with the shape the API sends (`{ id, type, createdAt, env, data }`). */
export function buildSample(type: string, slug = 'sample-product', now = new Date()): Sample {
  const base = { id: randomUUID(), type, createdAt: now.toISOString(), env: 'test' as const }
  switch (type) {
    case 'product.created':
    case 'product.updated':
      return {
        ...base,
        data: { id: randomUUID(), title: 'Sample product', slug, categories: [], collections: [] },
      }
    case 'product.deleted':
      return { ...base, data: { id: randomUUID(), title: 'Sample product', slug } }
    case 'stock.low':
      return {
        ...base,
        data: {
          productId: randomUUID(),
          productTitle: 'Sample product',
          variantId: randomUUID(),
          sku: 'SAMPLE-1',
          stock: 2,
          threshold: 5,
          ...(slug ? { slug } : {}),
        },
      }
    default:
      return { ...base, data: {} }
  }
}

/** The body, and the headers a delivery carries. */
export function buildRequest(secret: string, sample: Sample, now = new Date()) {
  const body = JSON.stringify(sample)
  return {
    body,
    headers: {
      'content-type': 'application/json',
      'haatbase-event-id': sample.id,
      'haatbase-event-type': sample.type,
      'haatbase-signature': signatureHeader(secret, body, now),
    },
  }
}

async function main() {
  loadEnvFiles()
  const args = process.argv.slice(2)
  const urlAt = args.indexOf('--url')
  const base =
    urlAt >= 0
      ? args.splice(urlAt, 2)[1]
      : (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000')
  const [event, slug] = args
  if (!event || !base) {
    console.error(
      `Usage: pnpm webhook:send <event> [slug] [--url <site>]\nEvents: ${EVENTS.join(', ')}`,
    )
    process.exit(1)
  }
  const secret = (process.env.HAATBASE_WEBHOOK_SECRET ?? '').split(',')[0]?.trim()
  if (!secret?.startsWith('whsec_')) {
    console.error('HAATBASE_WEBHOOK_SECRET is not set (it must start with "whsec_").')
    process.exit(1)
  }
  const sample = buildSample(event, slug)
  const { body, headers } = buildRequest(secret, sample)
  const url = `${base.replace(/\/+$/, '')}/api/webhooks/haatbase`
  const res = await fetch(url, { method: 'POST', headers, body })
  console.log(`${sample.type} ${sample.id} -> ${url}: ${res.status} ${await res.text()}`)
  if (!res.ok) process.exit(1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
