import 'server-only'
import { publicEnv } from '@/lib/env/public'
import { isForwardable, type ForwardTarget } from './allowlist'

export type ApiResult = { status: number; body: unknown; retryAfter?: number }

/**
 * Calls one allow-listed API endpoint as the signed-in person. Anything not on
 * the list throws, so a bug upstream cannot turn this into a general proxy.
 */
export async function forwardToApi(
  target: ForwardTarget,
  accessToken: string,
  env: 'test' | 'live',
): Promise<ApiResult> {
  if (!isForwardable(target))
    throw new Error(`Not an allowed API call: ${target.method} ${target.path.split('?')[0]}`)
  let response: Response
  try {
    response = await fetch(`${publicEnv.apiUrl}${target.path}`, {
      method: target.method,
      headers: {
        authorization: `Bearer ${accessToken}`,
        'haatbase-env': env,
        accept: 'application/json',
      },
      cache: 'no-store',
    })
  } catch {
    return {
      status: 502,
      body: { error: { code: 'NETWORK_ERROR', message: 'Could not reach the Haatbase API.' } },
    }
  }
  const text = await response.text()
  let body: unknown
  try {
    body = text ? JSON.parse(text) : undefined
  } catch {
    body = {
      error: {
        code: 'NON_JSON_RESPONSE',
        message: `The API answered ${response.status} with an unexpected body.`,
      },
    }
  }
  const ra = Number(response.headers.get('retry-after'))
  return {
    status: response.status,
    body,
    retryAfter: Number.isFinite(ra) && ra > 0 ? ra : undefined,
  }
}
