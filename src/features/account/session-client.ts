import type { AuthStore } from './auth-state'
import type { TokenStore } from '@/features/cart/token-store'
import { errorFromNetwork, errorFromResponse, HaatbaseError } from '@/lib/haatbase/errors'
import type { Customer } from './types'

export type SignInFields =
  | { kind: 'login'; email?: string; phone?: string; password: string }
  | {
      kind: 'register'
      email?: string
      phone?: string
      password: string
      name: string
      acceptsMarketing?: boolean
      whatsappOptIn?: boolean
      locale: string
    }
  | { kind: 'otp/verify'; phone: string; code: string; name?: string }

export type SignInResult = { customer: Customer; next: string }

export type SessionClientDeps = {
  guestTokens: TokenStore
  auth: AuthStore
  /**
   * True while a guest checkout is still unanswered. Signing in then would leave that order
   * (if it was made) out of reach, so sign-in waits until checkout has settled it.
   */
  pendingCheckout?: () => boolean
  /** Runs after the session changed, before anything refetches (clear drafts, attempts). */
  onChange?: () => void
  fetch?: typeof fetch
}

/**
 * The browser side of login, register, OTP and logout. It only talks to this site's own
 * `/api/account/*`: the tokens come back as httpOnly cookies and never reach this code.
 * The guest cart token goes up with the sign-in so the API can merge the carts; once that
 * succeeded the token is dropped (it is dead: `404 CART_NOT_FOUND`).
 */
export function createSessionClient(deps: SessionClientDeps) {
  const doFetch = (url: string, init: RequestInit) => (deps.fetch ?? globalThis.fetch)(url, init)

  async function post(path: string, body?: unknown): Promise<unknown> {
    let res: Response
    try {
      res = await doFetch(path, {
        method: 'POST',
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        credentials: 'same-origin',
        signal: AbortSignal.timeout(20_000),
      })
    } catch (cause) {
      throw errorFromNetwork(cause)
    }
    const json: unknown = await res.json().catch(() => undefined)
    if (!res.ok) throw errorFromResponse(res, json)
    return json
  }

  return {
    async signIn(fields: SignInFields, next?: string): Promise<SignInResult> {
      if (deps.pendingCheckout?.())
        throw new HaatbaseError({
          status: 409,
          code: 'CHECKOUT_PENDING',
          message: 'A guest checkout is still unanswered.',
        })
      const { kind, ...rest } = fields
      const cartToken = deps.guestTokens.get()
      const answer = (await post(`/api/account/${kind}`, {
        ...rest,
        ...(cartToken ? { cartToken } : {}),
        ...(next ? { next } : {}),
      })) as { customer: Customer; next: string }
      // The cookies are set. The guest cart now belongs to the account: forget its token.
      deps.guestTokens.clear()
      deps.onChange?.()
      deps.auth.notify()
      return { customer: answer.customer, next: answer.next }
    },
    /** Asks who is signed in; the server re-sets the first-name hint, so a renamed shopper sees it at once. */
    async refreshHint(): Promise<void> {
      try {
        await doFetch('/api/account/me', { credentials: 'same-origin' })
        deps.auth.notify()
      } catch {
        // The hint stays as it was.
      }
    },
    async signOut(): Promise<void> {
      try {
        await post('/api/account/logout')
      } catch (error) {
        // The server clears the cookies even when the API is down; a network error means nothing changed.
        if (error instanceof HaatbaseError && error.status === 0) throw error
      }
      deps.onChange?.()
      deps.auth.notify()
    },
  }
}
export type SessionClient = ReturnType<typeof createSessionClient>
