import type { NextRequest } from 'next/server'
import { clearedCookies } from '@/lib/session/cookies'
import { apiLogout, refreshSession } from '@/lib/session/api'
import { json, readSessionCookies, rejectForeignOrigin } from '@/lib/session/handler-utils'
import { withStaffToken } from '@/lib/session/with-session'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign
  // After 15 idle minutes only the refresh cookie is left: renew first, or the API would
  // never hear of the sign-out and the refresh token would live on for days.
  const outcome = await withStaffToken(readSessionCookies(request), apiLogout, {
    refresh: refreshSession,
  })
  // Our cookies go whatever the API answers (or if it is down).
  const revoked = outcome.kind === 'done' && outcome.result.status === 200
  return json({ ok: true, revoked }, 200, clearedCookies())
}
