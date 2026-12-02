import 'server-only'
import { publicEnv } from '@/lib/env/public'
import { MissingKeyError } from './errors'
import { makeClient, PUBLISHABLE_KEY_HEADER, type HaatbaseClient, type StorePaths } from './client'

/**
 * Storefront client for server code: publishable key plus, for a signed-in
 * shopper, their customer access token. The caller supplies the token; this
 * file never reads cookies.
 */
export function createStoreClient(customerToken?: string): HaatbaseClient<StorePaths> {
  const key = publicEnv.publishableKey
  if (!key) throw new MissingKeyError('NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY')
  const headers: Record<string, string> = { [PUBLISHABLE_KEY_HEADER]: key }
  if (customerToken) headers.Authorization = `Bearer ${customerToken}`
  return makeClient<StorePaths>(publicEnv.apiUrl, headers)
}
