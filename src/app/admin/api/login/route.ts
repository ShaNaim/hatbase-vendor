import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { sessionCookies } from '@/lib/session/cookies'
import { apiLogin } from '@/lib/session/api'
import { errorBody, json, rejectForeignOrigin } from '@/lib/session/handler-utils'
import { safeNext } from '@/lib/session/safe-next'

export const dynamic = 'force-dynamic'

const body = z.object({
  email: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
  storeId: z.uuid().optional(),
  next: z.string().max(2000).optional(),
})

export async function POST(request: NextRequest) {
  const foreign = rejectForeignOrigin(request)
  if (foreign) return foreign

  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success)
    return json(errorBody('VALIDATION_ERROR', 'Enter your email and password.'), 400)
  const { next, ...credentials } = parsed.data

  try {
    const session = await apiLogin(credentials)
    // A fresh sign-in always starts in test mode, so nobody lands in live by accident.
    const cookies = sessionCookies(session.tokens, session.profile, { env: 'test' })
    return json(
      {
        ok: true,
        next: safeNext(next),
        staff: { name: session.profile.staff.name },
        store: { name: session.profile.store.name },
      },
      200,
      cookies,
    )
  } catch (error) {
    if (!(error instanceof HaatbaseError)) throw error
    const status = error.status === 0 ? 502 : error.status
    return json(
      errorBody(error.code, error.message, { retryAfter: error.retryAfter }),
      status,
      [],
      error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {},
    )
  }
}
