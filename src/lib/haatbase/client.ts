import createClient, { type Client } from 'openapi-fetch'
import type { paths } from './schema'

/** The subset of `paths` whose keys start with one of the given prefixes. */
type PathsUnder<Prefix extends string> = {
  [K in keyof paths as K extends `${Prefix}${string}` ? K : never]: paths[K]
}

/** Open to anyone: access requests, plans. No key. */
export type AnonymousPaths = PathsUnder<'/v1/public/'>
/** Needs a publishable key; optionally a customer token. */
export type StorePaths = PathsUnder<'/v1/store/'>
/** Needs a staff token or a secret key. */
export type AdminPaths = PathsUnder<'/v1/admin/'>
/** What the browser-safe client may call. */
export type PublicClientPaths = AnonymousPaths & StorePaths

export type HaatbaseClient<P extends object> = Client<P>

/** openapi-fetch hands its fetch a ready-made `Request`. */
export type RequestFetch = (request: Request) => Promise<Response>

/** Shared plumbing: base URL, headers and (optionally) the fetch to use. */
export function makeClient<P extends object>(
  baseUrl: string,
  headers: Record<string, string>,
  fetch?: RequestFetch,
): HaatbaseClient<P> {
  return createClient<P>({ baseUrl, headers, ...(fetch ? { fetch } : {}) })
}

/** Header the API reads the publishable key from (securityScheme `publishableKey`). */
export const PUBLISHABLE_KEY_HEADER = 'X-Haatbase-Key'
/** Selects test or live for staff tokens (securityScheme `staffBearer`). */
export const ENV_HEADER = 'Haatbase-Env'
