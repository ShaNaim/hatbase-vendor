import { readTextLimited } from '@/lib/session/body-limit'
import { createDedupe, type Dedupe } from './dedupe'
import { tagsForEvent } from './events'
import { SIGNATURE_HEADER, verifySignature } from './signature'

export const MAX_WEBHOOK_BODY = 1_000_000

export type ReceiverDeps = {
  /** The signing secrets (several while one is being rotated). Empty means not configured. */
  secrets: readonly string[]
  expire: (tag: string) => void
  dedupe: Dedupe
  now?: () => Date
  log?: (line: string) => void
}

const reply = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/**
 * Handles one delivery: size cap, raw body, signature, replay and dedupe, then the cache tags.
 * A refused signature is always the same bare 401. Only the event type and id are logged, never
 * the payload, which can hold customer data.
 */
export async function receiveWebhook(request: Request, deps: ReceiverDeps): Promise<Response> {
  if (deps.secrets.length === 0) return reply(503, { error: 'webhook_not_configured' })
  const raw = await readTextLimited(request, MAX_WEBHOOK_BODY)
  if (raw === null) return reply(413, { error: 'too_large' })
  const verified = verifySignature(
    request.headers.get(SIGNATURE_HEADER),
    raw,
    deps.secrets,
    deps.now?.(),
  )
  if (!verified)
    return new Response(null, { status: 401, headers: { 'Cache-Control': 'no-store' } })

  let event: unknown
  try {
    event = JSON.parse(raw)
  } catch {
    return reply(400, { error: 'bad_json' })
  }
  const body = typeof event === 'object' && event !== null ? (event as Record<string, unknown>) : {}
  const header = (name: string) => request.headers.get(name)?.slice(0, 100) || null
  const type = header('Haatbase-Event-Type') ?? (typeof body.type === 'string' ? body.type : '')
  const id = header('Haatbase-Event-Id') ?? (typeof body.id === 'string' ? body.id : null)
  const safeType = type.slice(0, 60).replace(/[^\w.:-]/g, '?')

  if (id && deps.dedupe.has(id)) return reply(200, { ok: true, duplicate: true })

  const expired = tagsForEvent(type || body.type, body.data)
  try {
    for (const tag of expired) deps.expire(tag)
  } catch {
    // A failed refresh is answered with an error so the API retries the delivery later.
    deps.log?.(`webhook ${safeType} ${id ?? '-'} failed to refresh`)
    return reply(500, { error: 'refresh_failed' })
  }
  if (id) deps.dedupe.add(id)
  deps.log?.(`webhook ${safeType} ${id ?? '-'}`)
  return reply(200, { ok: true })
}

export { createDedupe }
