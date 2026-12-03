/**
 * One `Idempotency-Key` per checkout attempt.
 *
 * The key is kept (sessionStorage) together with a fingerprint of the request, so:
 *  - pressing again after a lost connection, a timeout or a 5xx re-sends the SAME key and
 *    the API either replays the order it already made or makes it once;
 *  - a reload in the middle of a request finds the same key and body again;
 *  - changing anything in the request, or a definite 4xx answer, gives a NEW key
 *    (the API would otherwise say IDEMPOTENCY_KEY_REUSED, or replay the same 4xx).
 */
export type Attempt = {
  key: string
  fingerprint: string
  startedAt: number
  /**
   * What was sent and with which cart token. If the page is closed while the request
   * runs and the order WAS made, the cart is spent and the token is gone from the cart
   * store; these let the shopper press "finish my order" and get the same order back.
   */
  request?: { body: unknown; cartToken: string }
  /**
   * Attempts that were still unanswered when the shopper changed something and pressed
   * again, newest first. If the cart turns out to be checked out already, one of these made
   * the order, and only its key can get the order (and its access token) back.
   */
  earlier?: Unanswered[]
}

/** The prefix of the stable "cart token" a signed-in shopper's attempts carry (they have no token). */
export const MEMBER_REF = 'member:'

/**
 * A signed-in shopper has one live cart at a time, and after an order the next one has a new id.
 * So their earlier attempts count as "the same cart" whatever the id (the API decides what an old
 * key still means), while a guest's attempt only counts for the very same token.
 */
export function sameCart(a: string | undefined, b: string | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  return a === b || (a.startsWith(MEMBER_REF) && b.startsWith(MEMBER_REF))
}

/** The attempt reference for a signed-in shopper's cart (see `Attempt.request.cartToken`). */
export const memberRef = (cartId: string) => `${MEMBER_REF}${cartId}`

export type Unanswered = { key: string; request: NonNullable<Attempt['request']> }

const MAX_EARLIER = 3

export type AttemptStore = {
  /** The key for this body: the stored one when the fingerprint matches, else a new one. */
  begin(fingerprint: string, request?: Attempt['request']): Attempt
  /** The stored attempt, if any (to tell the shopper a request may still be running). */
  current(): Attempt | null
  /** A definite answer arrived (order made, or a 4xx): the key is spent. */
  finish(): void
}

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const memory = new Map<string, string>()
const memoryBacking: Backing = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
}

function sessionBacking(): Backing {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.getItem('haatbase.probe')
      return sessionStorage
    }
  } catch {
    // Blocked: keep it in memory (a reload then loses it, which only costs a new key).
  }
  return memoryBacking
}

export function newKey(): string {
  return globalThis.crypto.randomUUID()
}

export function createAttemptStore(
  publishableKey: string,
  storage: Backing = sessionBacking(),
  now: () => number = Date.now,
  makeKey: () => string = newKey,
): AttemptStore {
  const slot = `haatbase.checkout-attempt.${publishableKey}`
  const read = (): Attempt | null => {
    try {
      const raw = storage.getItem(slot)
      const v: unknown = raw ? JSON.parse(raw) : null
      const a = v as Partial<Attempt> | null
      if (a && typeof a.key === 'string' && typeof a.fingerprint === 'string') {
        return {
          key: a.key,
          fingerprint: a.fingerprint,
          startedAt: Number(a.startedAt) || 0,
          ...(a.request ? { request: a.request } : {}),
          ...(Array.isArray(a.earlier) && a.earlier.length > 0 ? { earlier: a.earlier } : {}),
        }
      }
    } catch {
      // Unreadable: treat as none.
    }
    return null
  }
  return {
    current: read,
    begin(fingerprint, request) {
      const existing = read()
      // The API keeps a key for 24 hours; an older one is not worth reusing.
      if (
        existing &&
        existing.fingerprint === fingerprint &&
        now() - existing.startedAt < 12 * 3600_000
      ) {
        return existing
      }
      const fresh = existing && now() - existing.startedAt < 12 * 3600_000
      const earlier = (
        fresh
          ? [
              ...(existing.request ? [{ key: existing.key, request: existing.request }] : []),
              ...(existing.earlier ?? []),
            ]
          : []
      )
        // Another cart's attempt cannot have checked this cart out.
        .filter((e) => sameCart(e.request.cartToken, request?.cartToken))
        .slice(0, MAX_EARLIER)
      const attempt: Attempt = {
        key: makeKey(),
        fingerprint,
        startedAt: now(),
        ...(request ? { request } : {}),
        ...(earlier.length > 0 ? { earlier } : {}),
      }
      try {
        storage.setItem(slot, JSON.stringify(attempt))
      } catch {
        // Not persisted: still correct within this page's life.
      }
      return attempt
    },
    finish() {
      try {
        storage.removeItem(slot)
      } catch {
        // Nothing to clear.
      }
    },
  }
}

/** The same body always gives the same text, whatever order its keys were written in. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** Is this failure "we do not know whether the order was made"? */
export function isUncertain(error: { status: number; code: string }): boolean {
  if (error.status === 0) return true // no answer: network, timeout, abort
  if (error.status >= 500) return true // includes 503; STORE_MAINTENANCE is rejected before anything runs but retrying with the same key is still safe
  if (error.status === 429) return true // rejected before running; same key is safe and avoids a second order if the limit hit late
  if (error.status === 409 && error.code === 'IDEMPOTENCY_IN_PROGRESS') return true
  return false
}
