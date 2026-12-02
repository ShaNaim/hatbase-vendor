import 'server-only'
import { publicEnv } from '@/lib/env/public'
import { HaatbaseError, errorFromResponse, errorFromNetwork } from '@/lib/haatbase/errors'
import { createRefresher, type RefreshResult } from './refresh'
import { profileFromAuth, type Profile } from './profile'
import type { SessionTokens } from './cookies'

/** What login and refresh give the handlers. Contains tokens: server only, never serialised to a client. */
export type AuthSession = { tokens: SessionTokens; profile: Profile }

type AuthBody = {
  accessToken: string
  refreshToken: string
  expiresIn: number
  staff: { id: string; name: string; email: string }
  store: Profile['store']
  stores: Profile['store'][]
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  try {
    return text ? JSON.parse(text) : undefined
  } catch {
    return text
  }
}

function toSession(body: AuthBody): AuthSession {
  return {
    tokens: {
      accessToken: body.accessToken,
      refreshToken: body.refreshToken,
      expiresIn: body.expiresIn,
    },
    profile: profileFromAuth(body),
  }
}

/** Signs in. Throws a `HaatbaseError` for any failure (never includes the password). */
export async function apiLogin(input: {
  email: string
  password: string
  storeId?: string
}): Promise<AuthSession> {
  let response: Response
  try {
    response = await fetch(`${publicEnv.apiUrl}/v1/admin/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(input),
      cache: 'no-store',
    })
  } catch (cause) {
    throw errorFromNetwork(cause)
  }
  const body = await readJson(response)
  if (!response.ok) throw errorFromResponse(response, body)
  return toSession(body as AuthBody)
}

async function callRefresh(refreshToken: string): Promise<RefreshResult<AuthSession>> {
  let response: Response
  try {
    response = await fetch(`${publicEnv.apiUrl}/v1/admin/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    })
  } catch {
    return { kind: 'unavailable', status: 0 }
  }
  const body = await readJson(response)
  if (response.ok) return { kind: 'ok', session: toSession(body as AuthBody) }
  const err = errorFromResponse(response, body)
  // 400 means the request itself was malformed (for example an empty token): the cookie is useless too.
  if (response.status === 401 || response.status === 403 || response.status === 400)
    return { kind: 'rejected', status: response.status, code: err.code }
  return { kind: 'unavailable', status: response.status, retryAfter: err.retryAfter }
}

/** Single-flight refresh shared by every handler in this process. */
export const refreshSession = createRefresher<AuthSession>(callRefresh)

/** Best effort: the caller clears cookies whether this works or not. */
export async function apiLogout(accessToken: string): Promise<{ status: number }> {
  try {
    const response = await fetch(`${publicEnv.apiUrl}/v1/admin/auth/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
      cache: 'no-store',
    })
    return { status: response.status }
  } catch {
    return { status: 502 }
  }
}

/**
 * `GET /v1/admin/auth/me`, for the checks a handler makes before changing something.
 * Never throws: the caller may hold freshly rotated tokens that must still reach the browser.
 */
export async function apiMe(
  accessToken: string,
  env: 'test' | 'live',
): Promise<{ status: number; body: unknown }> {
  try {
    const response = await fetch(`${publicEnv.apiUrl}/v1/admin/auth/me`, {
      headers: {
        authorization: `Bearer ${accessToken}`,
        'haatbase-env': env,
        accept: 'application/json',
      },
      cache: 'no-store',
    })
    return { status: response.status, body: await readJson(response) }
  } catch {
    return { status: 502, body: undefined }
  }
}

export { HaatbaseError }
