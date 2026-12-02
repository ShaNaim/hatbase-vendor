import { publicEnv } from '@/lib/env/public'
import { MissingKeyError } from './errors'
import {
  makeClient,
  PUBLISHABLE_KEY_HEADER,
  type AnonymousPaths,
  type HaatbaseClient,
  type PublicClientPaths,
  type RequestFetch,
} from './client'

export type PublicClientOptions = {
  apiUrl?: string
  publishableKey?: string
  /** A custom fetch, for example one that sets Next's cache tags. */
  fetch?: RequestFetch
}

/**
 * Publishable-key client for `/v1/public/*` and `/v1/store/*`. Safe in the
 * browser and on the server. Throws `MissingKeyError` when there is no key.
 */
export function createPublicClient(
  options: PublicClientOptions = {},
): HaatbaseClient<PublicClientPaths> {
  const key = options.publishableKey ?? publicEnv.publishableKey
  if (!key) throw new MissingKeyError('NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY')
  return makeClient<PublicClientPaths>(
    options.apiUrl ?? publicEnv.apiUrl,
    { [PUBLISHABLE_KEY_HEADER]: key },
    options.fetch,
  )
}

/** For the few `/v1/public/*` routes that need no key at all, such as access requests. */
export function createAnonymousClient(apiUrl?: string): HaatbaseClient<AnonymousPaths> {
  return makeClient<AnonymousPaths>(apiUrl ?? publicEnv.apiUrl, {})
}
