import { CUSTOMER_HINT_COOKIE } from '@/lib/session/customer'

/**
 * "Is someone signed in?", for the browser. The only thing scripts can see is the hint
 * cookie (no token): its presence means a session exists, its value is a first name.
 * The server never trusts it; it only lets cached pages show an account link and lets
 * the cart pick the right transport.
 */
export function readHint(cookieString: string): string | null {
  for (const part of cookieString.split(';')) {
    const at = part.indexOf('=')
    if (at < 0 || part.slice(0, at).trim() !== CUSTOMER_HINT_COOKIE) continue
    const raw = part.slice(at + 1).trim()
    if (raw === '') return null
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  return null
}

export type AuthStore = {
  isSignedIn(): boolean
  /** A first name for the header, or null. */
  name(): string | null
  /** Called when this tab or another one signs in or out (and when the window regains focus). */
  subscribe(listener: () => void): () => void
  /** The session changed in this tab (a handler set or cleared the cookies): tell everyone. */
  notify(): void
}

type Channel = {
  postMessage(message: unknown): void
  addEventListener(type: 'message', listener: () => void): void
  removeEventListener(type: 'message', listener: () => void): void
  close(): void
}

export type AuthStoreOptions = {
  cookie?: () => string
  /** `null` turns the cross-tab channel off (tests, old browsers). */
  channel?: (() => Channel) | null
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null
}

export const AUTH_CHANNEL = 'haatbase-auth'

export function createAuthStore(options: AuthStoreOptions = {}): AuthStore {
  const cookie = options.cookie ?? (() => (typeof document === 'undefined' ? '' : document.cookie))
  const makeChannel =
    options.channel === undefined
      ? typeof BroadcastChannel === 'undefined'
        ? null
        : () => new BroadcastChannel(AUTH_CHANNEL) as unknown as Channel
      : options.channel
  const target =
    options.target === undefined ? (typeof window === 'undefined' ? null : window) : options.target
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())
  let channel: Channel | null = null

  const hint = () => {
    const v = readHint(cookie())
    return v === '-' ? '' : v
  }

  return {
    isSignedIn: () => hint() !== null,
    name: () => {
      const v = hint()
      return v ? v : null
    },
    subscribe(listener) {
      if (listeners.size === 0) {
        channel = makeChannel ? makeChannel() : null
        channel?.addEventListener('message', emit)
        target?.addEventListener('focus', emit)
      }
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          channel?.removeEventListener('message', emit)
          channel?.close()
          channel = null
          target?.removeEventListener('focus', emit)
        }
      }
    },
    notify() {
      // Other tabs hear it through the channel; this one is told directly.
      try {
        const sender = makeChannel ? makeChannel() : null
        sender?.postMessage('changed')
        sender?.close()
      } catch {
        // No channel: other tabs notice when they regain focus.
      }
      emit()
    },
  }
}
