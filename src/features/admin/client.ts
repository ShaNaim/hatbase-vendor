import { errorFromNetwork, errorFromResponse, HaatbaseError } from '@/lib/haatbase/errors'
import { navigate } from '@/lib/navigate'

type QueryValue = string | number | boolean | null | undefined

export type StaffRequest = {
  query?: Record<string, QueryValue>
  body?: unknown
  idempotencyKey?: string
  signal?: AbortSignal
}

const TIMEOUT_MS = 30_000

/** Where a person goes when the handler says the session is over. */
export function loginUrl(current: string): string {
  return `/admin/login?${new URLSearchParams({ reason: 'expired', next: current })}`
}

export function buildPath(path: string, query: StaffRequest['query']): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
  }
  const text = qs.toString()
  return `/admin/api/${path.replace(/^\/+/, '')}${text ? `?${text}` : ''}`
}

export type StaffClientOptions = {
  fetch?: typeof fetch
  /** Called when the session is gone. The default goes to the sign-in page. */
  onExpired?: () => void
}

/**
 * The staff client: one function over `/admin/api/*`. It returns the API's JSON, or throws a
 * `HaatbaseError` (the same type the rest of the code uses). A 401 means the handler could not
 * renew the session, so the browser goes to the sign-in page and comes back to where it was.
 */
export function createStaffClient(options: StaffClientOptions = {}) {
  const doFetch = (input: string, init: RequestInit) =>
    (options.fetch ?? globalThis.fetch)(input, init)
  const expire =
    options.onExpired ??
    (() => navigate(loginUrl(`${window.location.pathname}${window.location.search}`)))

  async function request<T>(method: string, path: string, req: StaffRequest = {}): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (req.body !== undefined) headers['content-type'] = 'application/json'
    if (req.idempotencyKey) headers['idempotency-key'] = req.idempotencyKey
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    let response: Response
    try {
      response = await doFetch(buildPath(path, req.query), {
        method,
        headers,
        credentials: 'same-origin',
        ...(req.body !== undefined ? { body: JSON.stringify(req.body) } : {}),
        signal: req.signal ? AbortSignal.any([req.signal, timeout]) : timeout,
      })
    } catch (cause) {
      if (req.signal?.aborted) throw cause
      throw errorFromNetwork(cause)
    }
    if (response.status === 204) return undefined as T
    const text = await response.text()
    let parsed: unknown
    try {
      parsed = text ? JSON.parse(text) : undefined
    } catch {
      parsed = text
    }
    if (!response.ok) {
      const error = errorFromResponse(response, parsed)
      if (response.status === 401) {
        expire()
        throw new HaatbaseError({
          status: 401,
          code: 'SESSION_EXPIRED',
          message: 'Your session has ended. Sign in again.',
        })
      }
      throw error
    }
    return parsed as T
  }

  return {
    request,
    get: <T>(path: string, query?: StaffRequest['query'], signal?: AbortSignal) =>
      request<T>('GET', path, { ...(query ? { query } : {}), ...(signal ? { signal } : {}) }),
    post: <T>(path: string, body?: unknown, extra: Pick<StaffRequest, 'idempotencyKey'> = {}) =>
      request<T>('POST', path, { body, ...extra }),
    put: <T>(path: string, body: unknown) => request<T>('PUT', path, { body }),
    patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, { body }),
    delete: (path: string) => request<void>('DELETE', path),
  }
}

export type StaffClient = ReturnType<typeof createStaffClient>

/** The browser's shared client. */
export const staff: StaffClient = createStaffClient()
