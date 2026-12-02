import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { ENV_COOKIE, REFRESH_MAX_AGE_SECONDS } from '@/lib/session/constants'
import { cookieOptions } from '@/lib/session/cookies'
import { apiMe, refreshSession } from '@/lib/session/api'
import {
  errorBody,
  json,
  outcomeFailure,
  readSessionCookies,
  rejectForeignOrigin,
} from '@/lib/session/handler-utils'
import { evaluateEnvSwitch } from '@/lib/session/env-switch'
import { withStaffToken } from '@/lib/session/with-session'

export const dynamic = 'force-dynamic'

const body = z.object({ env: z.enum(['test', 'live']) })

export async function POST(request: NextRequest) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success)
    return json(errorBody('VALIDATION_ERROR', 'env must be "test" or "live".'), 400)
  const { env } = parsed.data

  const session = readSessionCookies(request)
  // Always ask the API for the store's current live-mode status instead of trusting a cookie.
  const outcome = await withStaffToken(
    session,
    async (token) => {
      const me = await apiMe(token, 'test')
      return me
    },
    { refresh: refreshSession },
  )
  if (outcome.kind !== 'done') return outcomeFailure(outcome)
  const me = outcome.result
  if (me.status !== 200)
    return json(
      errorBody('UPSTREAM_ERROR', 'Could not check live mode.'),
      me.status === 403 ? 403 : 502,
      outcome.cookies,
    )
  const status = (me.body as { data?: { store?: { liveModeStatus?: string } } }).data?.store
    ?.liveModeStatus
  const decision = evaluateEnvSwitch(env, status)
  if (!decision.ok)
    return json(
      errorBody(decision.code, decision.message, { liveModeStatus: status }),
      403,
      outcome.cookies,
    )
  return json({ ok: true, env }, 200, [
    ...outcome.cookies,
    { name: ENV_COOKIE, value: env, options: cookieOptions(REFRESH_MAX_AGE_SECONDS) },
  ])
}
