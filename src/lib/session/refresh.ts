import 'server-only'
import { createHash } from 'node:crypto'

/**
 * The API revokes the whole session when a refresh token is used twice
 * (API_FEEDBACK 3), and a web page normally fires several requests at once. So
 * refreshing is single-flight:
 *
 *  - Concurrent calls with the same old token share one API call.
 *  - A successful answer is kept for a few seconds under a hash of the old
 *    token, so a request that arrives late (it still carries the old cookie)
 *    gets the same new pair instead of replaying the old token.
 *  - Failures are never kept: a network blip or a 5xx must not poison the next try.
 *
 * Memory is per server process. With several instances, route a session to one
 * instance or put this map in a shared store; the API ought to accept the
 * previous token briefly itself (feedback 3).
 */
export type RefreshResult<S> =
  | { kind: 'ok'; session: S }
  /** 401/403: the token is dead. Clear the cookies. */
  | { kind: 'rejected'; status: number; code?: string }
  /** Network error, 5xx or 429. Keep the cookies and try again later. */
  | { kind: 'unavailable'; status: number; retryAfter?: number }

export type RefreshOptions = { ttlMs?: number; maxEntries?: number; now?: () => number }

export function createRefresher<S>(
  doRefresh: (refreshToken: string) => Promise<RefreshResult<S>>,
  options: RefreshOptions = {},
) {
  const ttlMs = options.ttlMs ?? 10_000
  const maxEntries = options.maxEntries ?? 1000
  const now = options.now ?? Date.now
  const inflight = new Map<string, Promise<RefreshResult<S>>>()
  const recent = new Map<string, { session: S; expires: number }>()

  const keyOf = (token: string) => createHash('sha256').update(token).digest('hex')

  function sweep() {
    const t = now()
    for (const [k, v] of recent) if (v.expires <= t) recent.delete(k)
    while (recent.size > maxEntries) {
      const oldest = recent.keys().next().value
      if (oldest === undefined) break
      recent.delete(oldest)
    }
  }

  return async function refresh(oldRefreshToken: string): Promise<RefreshResult<S>> {
    sweep()
    const key = keyOf(oldRefreshToken)
    const kept = recent.get(key)
    if (kept) return { kind: 'ok', session: kept.session }
    const running = inflight.get(key)
    if (running) return running

    const promise = (async () => {
      try {
        const result = await doRefresh(oldRefreshToken)
        if (result.kind === 'ok')
          recent.set(key, { session: result.session, expires: now() + ttlMs })
        return result
      } catch {
        return { kind: 'unavailable', status: 0 } as const
      } finally {
        inflight.delete(key)
      }
    })()
    inflight.set(key, promise)
    return promise
  }
}
