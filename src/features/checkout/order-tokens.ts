/**
 * The guest's proof that an order is theirs (`accessToken` from checkout), kept per
 * order id in localStorage for 7 days. Never put in a URL, a log or a cookie.
 */
export const ORDER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000

type Entry = { token: string; expiresAt: number }
type Book = Record<string, Entry>

export type OrderTokens = {
  save(orderId: string, token: string): void
  get(orderId: string): string | null
  forget(orderId: string): void
  /** Order ids that still have a token, newest first. */
  ids(): string[]
}

const memory = new Map<string, string>()

function backing(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.getItem('haatbase.probe')
      return localStorage
    }
  } catch {
    // Blocked storage: fall through to memory.
  }
  return {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => void memory.set(k, v),
  }
}

export function createOrderTokens(
  publishableKey: string,
  now: () => number = Date.now,
  storage: Pick<Storage, 'getItem' | 'setItem'> = backing(),
): OrderTokens {
  const key = `haatbase.orders.${publishableKey}`
  const read = (): Book => {
    try {
      const raw = storage.getItem(key)
      const parsed: unknown = raw ? JSON.parse(raw) : {}
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
      const book: Book = {}
      for (const [id, e] of Object.entries(parsed)) {
        const entry = e as Partial<Entry>
        if (typeof entry?.token === 'string' && typeof entry.expiresAt === 'number') {
          if (entry.expiresAt > now()) book[id] = { token: entry.token, expiresAt: entry.expiresAt }
        }
      }
      return book
    } catch {
      return {}
    }
  }
  const write = (book: Book) => {
    try {
      storage.setItem(key, JSON.stringify(book))
    } catch {
      // Quota or blocked: the order page then asks the shopper to use tracking.
    }
  }
  return {
    save(orderId, token) {
      const book = read() // read() already drops expired entries
      book[orderId] = { token, expiresAt: now() + ORDER_TOKEN_TTL_MS }
      write(book)
    },
    get(orderId) {
      return read()[orderId]?.token ?? null
    },
    forget(orderId) {
      const book = read()
      delete book[orderId]
      write(book)
    },
    ids() {
      return Object.entries(read())
        .sort((a, b) => b[1].expiresAt - a[1].expiresAt)
        .map(([id]) => id)
    },
  }
}
