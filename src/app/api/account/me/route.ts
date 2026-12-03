import type { NextRequest } from 'next/server'
import { matchStoreRoute } from '@/lib/session/customer-allowlist'
import { hintCookie, pickView } from '@/lib/session/customer'
import { customerKit, forwardStore } from '@/lib/session/customer-api'
import { errorBody, json, outcomeFailure, readCustomerCookies } from '@/lib/session/handler-utils'
import { withSessionToken } from '@/lib/session/with-session'

export const dynamic = 'force-dynamic'

const ME = matchStoreRoute('GET', ['me']) as NonNullable<ReturnType<typeof matchStoreRoute>>

/**
 * Who is signed in. Without cookies it answers `{ signedIn: false }` with a 200 (a normal
 * state, not an error), so a page can ask without filling the console with 401s. Asking also
 * renews the session and refreshes the display-name hint.
 */
export async function GET(request: NextRequest) {
  const cookies = readCustomerCookies(request)
  if (!cookies.accessToken && !cookies.refreshToken) return json({ signedIn: false })
  const outcome = await withSessionToken(
    cookies,
    async (token) => {
      const { status, response } = await forwardStore(ME, token)
      const body: unknown = response ? await response.json().catch(() => undefined) : undefined
      return { status, body }
    },
    customerKit,
  )
  if (outcome.kind === 'signed_out') return json({ signedIn: false }, 200, outcome.cookies)
  if (outcome.kind !== 'done') return outcomeFailure(outcome)
  const { status, body } = outcome.result
  const customer = pickView((body as { data?: unknown } | undefined)?.data)
  if (status !== 200 || !customer)
    return json(
      body ?? errorBody('UPSTREAM_ERROR', 'Could not load the account.'),
      status || 502,
      outcome.cookies,
    )
  // The hint's name is kept in step with the profile (a name change in another tab).
  return json({ signedIn: true, customer }, 200, [...outcome.cookies, hintCookie(customer.name)])
}
