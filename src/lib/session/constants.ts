/**
 * The staff panel keeps its session in cookies scoped to `/admin`, so the
 * storefront never receives them. Handlers therefore live under `/admin/api`.
 */
export const COOKIE_PATH = '/admin'
export const ACCESS_COOKIE = 'hb_at'
export const REFRESH_COOKIE = 'hb_rt'
/** Non-secret profile for the shell (names, role, store list). Never holds a token. */
export const PROFILE_COOKIE = 'hb_profile'
/** `test` or `live`. Sent to the API as the `Haatbase-Env` header. */
export const ENV_COOKIE = 'hb_env'

/** The API's refresh token lives 14 days (read from its source; the OpenAPI document does not say). */
export const REFRESH_MAX_AGE_SECONDS = 14 * 24 * 60 * 60
/** Used when the API does not say how long an access token lasts (it says 15 minutes). */
export const DEFAULT_ACCESS_MAX_AGE_SECONDS = 15 * 60

export type StaffEnv = 'test' | 'live'
export const parseEnvCookie = (value: string | undefined): StaffEnv =>
  value === 'live' ? 'live' : 'test'
