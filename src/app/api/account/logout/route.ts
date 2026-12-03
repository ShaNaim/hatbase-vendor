import type { NextRequest } from 'next/server'
import { clearedCustomerCookies } from '@/lib/session/customer'
import { customerKit, customerLogout } from '@/lib/session/customer-api'
import { json, readCustomerCookies, rejectForeignOrigin } from '@/lib/session/handler-utils'
import { withSessionToken } from '@/lib/session/with-session'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign
  // Renew first when only the refresh cookie is left, or the API would never hear of the sign-out.
  const outcome = await withSessionToken(readCustomerCookies(request), customerLogout, customerKit)
  const revoked = outcome.kind === 'done' && outcome.result.status === 200
  // Our cookies go whatever the API answers (or if it is down).
  return json({ ok: true, revoked }, 200, clearedCustomerCookies())
}
