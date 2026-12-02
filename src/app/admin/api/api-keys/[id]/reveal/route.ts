import type { NextRequest } from 'next/server'
import { canReveal, type ApiKeyRow } from '@/lib/api-keys'
import { targets } from '@/lib/session/allowlist'
import { refreshSession } from '@/lib/session/api'
import { forwardToApi, type ApiResult } from '@/lib/session/forward'
import {
  errorBody,
  json,
  outcomeFailure,
  readSessionCookies,
  rejectForeignOrigin,
} from '@/lib/session/handler-utils'
import { withStaffToken } from '@/lib/session/with-session'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/**
 * The one place a secret key is sent to a browser: the signed-in owner's
 * explicit click on their own TEST key. The handler looks the key up first and
 * refuses anything that is not an active test secret key, before the API is
 * asked (the API refuses live keys too).
 */
export async function POST(request: NextRequest, { params }: Params) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign
  const { id } = await params
  let target
  try {
    target = targets.revealApiKey(id)
  } catch {
    return json(errorBody('NOT_FOUND', 'No such key.'), 404)
  }
  const session = readSessionCookies(request)

  const outcome = await withStaffToken(
    session,
    async (token): Promise<ApiResult> => {
      const list = await forwardToApi(targets.listApiKeys(), token, 'test')
      if (list.status !== 200) return list
      const keys = (list.body as { data?: ApiKeyRow[] }).data ?? []
      const key = keys.find((k) => k.id === id)
      if (!key) return { status: 404, body: errorBody('NOT_FOUND', 'No such key.') }
      if (!canReveal(key))
        return {
          status: 409,
          body: errorBody(
            'KEY_NOT_REVEALABLE',
            'Only an active test secret key can be revealed here.',
          ),
        }
      return forwardToApi(target, token, 'test')
    },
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
