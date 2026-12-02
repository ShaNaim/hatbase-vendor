import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  ACCESS_COOKIE,
  ENV_COOKIE,
  parseEnvCookie,
  PROFILE_COOKIE,
  REFRESH_COOKIE,
  type StaffEnv,
} from './constants'
import { parseProfile, type Profile } from './profile'

export type PanelSession = { profile: Profile; env: StaffEnv }

/** A refresh redirect younger than this means a missing cookie is a loop, not an expiry. */
const LOOP_WINDOW_SECONDS = 30

export function looksLikeRefreshLoop(rf: string | undefined, nowSeconds: number): boolean {
  const at = Number(rf)
  return Number.isFinite(at) && at > 0 && nowSeconds - at < LOOP_WINDOW_SECONDS
}

const loginUrl = (path: string, reason?: string) =>
  `/admin/login?${new URLSearchParams({ ...(reason ? { reason } : {}), next: path })}`

/**
 * Guard for pages under /admin. Server components cannot set cookies, so when
 * the access cookie is gone but the refresh cookie is not, the browser is sent
 * to the refresh handler, which renews the session and comes back to `path`.
 * `rf` (set by that handler) stops a loop if cookies are blocked.
 */
export async function requireSession(
  path: string,
  searchParams: { rf?: string } = {},
): Promise<PanelSession> {
  const jar = await cookies()
  const profile = parseProfile(jar.get(PROFILE_COOKIE)?.value)
  const access = jar.get(ACCESS_COOKIE)?.value
  const refresh = jar.get(REFRESH_COOKIE)?.value
  if (!profile || (!access && !refresh)) redirect(loginUrl(path))
  if (!access) {
    if (looksLikeRefreshLoop(searchParams.rf, Date.now() / 1000))
      redirect(loginUrl(path, 'cookies'))
    redirect(`/admin/api/refresh?${new URLSearchParams({ next: path })}`)
  }
  return { profile, env: parseEnvCookie(jar.get(ENV_COOKIE)?.value) }
}
