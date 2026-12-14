import 'server-only'
import { revalidateTag } from 'next/cache'
import { serverEnv } from '@/lib/env/server'
import { createDedupe } from '@/lib/webhooks/dedupe'
import { receiveWebhook } from '@/lib/webhooks/receiver'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const dedupe = createDedupe()

/**
 * Where Haatbase delivers events (Developers, Webhooks). A product event expires the cached
 * storefront copy at once instead of after a minute. See README, "Webhooks".
 */
export function POST(request: Request) {
  return receiveWebhook(request, {
    secrets: serverEnv.webhookSecrets,
    expire: (tag) => revalidateTag(tag, { expire: 0 }),
    dedupe,
    log: (line) => console.info(line),
  })
}
