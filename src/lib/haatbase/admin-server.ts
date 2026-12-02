import 'server-only'
import { publicEnv } from '@/lib/env/public'
import { ENV_HEADER, makeClient, type AdminPaths, type HaatbaseClient } from './client'

/**
 * Store-admin client for server code, acting as the signed-in staff member.
 * The caller supplies the token; this file never reads cookies.
 */
export function createAdminClient(
  staffToken: string,
  env: 'test' | 'live' = 'test',
): HaatbaseClient<AdminPaths> {
  return makeClient<AdminPaths>(publicEnv.apiUrl, {
    Authorization: `Bearer ${staffToken}`,
    [ENV_HEADER]: env,
  })
}
