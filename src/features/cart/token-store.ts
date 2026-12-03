/**
 * The guest cart token, in localStorage, keyed by the publishable key so two stores
 * (or test and live keys) can never mix carts. Other tabs are told about changes
 * through the browser's `storage` event; `bump()` is how a tab says "the cart changed".
 */
export type TokenStore = {
  get(): string | null
  set(token: string): void
  clear(): void
  /** Tell other tabs the cart's contents changed (they refetch). */
  bump(): void
  /** Called on a token change in this tab or any other, and on `bump` from other tabs. */
  subscribe(listener: () => void): () => void
}

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function createTokenStore(
  publishableKey: string,
  storage?: Backing | null,
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null,
): TokenStore {
  const tokenKey = `haatbase.cart.${publishableKey}`
  const bumpKey = `haatbase.cart-bump.${publishableKey}`
  const memory = new Map<string, string>()
  const fallback: Backing = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => void memory.set(k, v),
    removeItem: (k) => void memory.delete(k),
  }
  const pick = (): Backing => {
    if (storage) return storage
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.getItem('haatbase.probe')
        return localStorage
      }
    } catch {
      // Blocked storage (private window): this tab still works, on memory.
    }
    return fallback
  }
  const store = pick()
  const win = target === undefined ? (typeof window === 'undefined' ? null : window) : target
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  const onStorage = (event: Event) => {
    const e = event as StorageEvent
    if (e.key === null || e.key === tokenKey || e.key === bumpKey) emit()
  }

  return {
    get() {
      try {
        const v = store.getItem(tokenKey)
        return v && v.length > 0 ? v : null
      } catch {
        return null
      }
    },
    set(token) {
      try {
        store.setItem(tokenKey, token)
      } catch {
        memory.set(tokenKey, token)
      }
      emit()
    },
    clear() {
      try {
        store.removeItem(tokenKey)
      } catch {
        // Nothing stored.
      }
      memory.delete(tokenKey)
      emit()
    },
    bump() {
      try {
        store.setItem(bumpKey, String(Date.now()))
      } catch {
        // Other tabs just refetch when they regain focus.
      }
    },
    subscribe(listener) {
      if (listeners.size === 0) win?.addEventListener('storage', onStorage)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) win?.removeEventListener('storage', onStorage)
      }
    },
  }
}

/**
 * For a signed-in shopper the cart is the one behind the session cookie, so there is no
 * token to keep: this store always answers with a fixed marker, ignores writes, and passes
 * on the "cart changed" signals other tabs send (those still ride the guest store's channel).
 */
export function createMemberTokenStore(guest: TokenStore, marker: string): TokenStore {
  return {
    get: () => marker,
    set: () => undefined,
    clear: () => undefined,
    bump: () => guest.bump(),
    subscribe: (listener) => guest.subscribe(listener),
  }
}
