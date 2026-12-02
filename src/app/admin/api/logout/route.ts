import type { NextRequest } from 'next/server'
import { clearedCookies } from '@/lib/session/cookies'
import { apiLogout } from '@/lib/session/api'
import { json, readSessionCookies, rejectForeignOrigin } from '@/lib/session/handler-utils'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign
  const { accessToken } = readSessionCookies(request)
  // Tell the API, but clear our cookies whatever it answers (or if it is down).
  const revoked = accessToken ? await apiLogout(accessToken) : false
  return json({ ok: true, revoked }, 200, clearedCookies())
}
