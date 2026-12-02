import type { NextRequest } from 'next/server'
import { targets } from '@/lib/session/allowlist'
import { refreshSession } from '@/lib/session/api'
import { forwardToApi } from '@/lib/session/forward'
import { json, outcomeFailure, readSessionCookies } from '@/lib/session/handler-utils'
import { withStaffToken } from '@/lib/session/with-session'

export const dynamic = 'force-dynamic'

/** Lists the store's API keys. Publishable keys come with their value; secret keys never do. */
export async function GET(request: NextRequest) {
  const session = readSessionCookies(request)
  const outcome = await withStaffToken(
    session,
    (token) => forwardToApi(targets.listApiKeys(), token, session.env),
    { refresh: refreshSession },
  )
  if (outcome.kind !== 'done') return outcomeFailure(outcome)
  const { status, body, retryAfter } = outcome.result
  return json(
    body ?? {},
    status,
    outcome.cookies,
    retryAfter ? { 'Retry-After': String(retryAfter) } : {},
  )
}
