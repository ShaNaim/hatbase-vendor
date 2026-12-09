'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { publicEnv } from '@/lib/env/public'
import {
  createAccountApi,
  createAuthApi,
  type AccountApi,
  type AuthApi,
} from '@/features/account/api'
import { createAuthStore, type AuthStore } from '@/features/account/auth-state'
import { createSessionClient, type SessionClient } from '@/features/account/session-client'
import { createAttemptStore, MEMBER_REF } from '@/features/checkout/idempotency'
import { clearDraft } from '@/features/checkout/schema'
import { createStoreApi, MEMBER_CART_TOKEN, type StoreApi } from './api'
import { browserLock, CartController, CartGoneError } from './controller'
import { createMemberTokenStore, createTokenStore, type TokenStore } from './token-store'
import type { Cart } from './types'

type Ctx = {
  publishableKey: string
  /**
   * The api for the cart, checkout and the shopper's own orders: straight to the API for a
   * guest, through this site's proxy (session cookie) for a signed-in shopper.
   */
  api: StoreApi
  /** Always straight to the API: tracking, recovery without a session, orders opened with a guest token. */
  directApi: StoreApi
  controller: CartController
  /** The active cart token store: the guest's localStorage token, or a fixed marker when signed in. */
  tokens: TokenStore
  /** The guest cart token in localStorage, whichever mode is active. */
  guestTokens: TokenStore
  auth: AuthStore
  signedIn: boolean
  accountApi: AccountApi
  authApi: AuthApi
  session: SessionClient
  features: Features
  queryClient: QueryClient
  track: <T>(job: Promise<T>) => Promise<T>
}

export type Features = { wishlist: boolean }

const CartContext = createContext<Ctx | null>(null)
/** How many cart changes are on their way. */
const BusyContext = createContext(0)

export const cartKey = (publishableKey: string, mode: 'guest' | 'member' = 'guest') =>
  ['cart', publishableKey, mode] as const

export type CartProviderProps = {
  children: ReactNode
  /** What the store's plan switches on (from `store/info.features`). */
  features?: Features
  /** For tests: use these instead of building them from the environment. */
  override?: Pick<Ctx, 'publishableKey' | 'api' | 'controller' | 'tokens'> &
    Partial<
      Pick<Ctx, 'directApi' | 'guestTokens' | 'auth' | 'accountApi' | 'authApi' | 'session'>
    > & {
      queryClient?: QueryClient
      signedIn?: boolean
    }
}

const NO_FEATURES: Features = { wishlist: false }

/** A guest checkout attempt from the last 12 hours whose answer never arrived. */
function guestCheckoutPending(publishableKey: string): boolean {
  const attempt = createAttemptStore(publishableKey).current()
  const token = attempt?.request?.cartToken
  return Boolean(
    token && !token.startsWith(MEMBER_REF) && Date.now() - attempt.startedAt < 12 * 3600_000,
  )
}

/**
 * TanStack Query and the cart controller for the storefront. It makes no request by
 * itself: the cart is read only when a cart token exists in this browser.
 */
export function CartProvider({ children, features = NO_FEATURES, override }: CartProviderProps) {
  const [queryClient] = useState(
    () =>
      override?.queryClient ??
      new QueryClient({
        defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 15_000, retry: 1 } },
      }),
  )
  const [busy, setBusy] = useState(0)
  const auth = useMemo(() => override?.auth ?? createAuthStore(), [override])
  const signedInNow = useSyncExternalStore(auth.subscribe, auth.isSignedIn, () => false)
  const signedIn = override?.signedIn ?? signedInNow

  const parts = useMemo(() => {
    if (override) return null
    const key = publicEnv.publishableKey
    if (!key) return null
    // The server render never calls these; it only needs something well-formed.
    const origin = typeof window === 'undefined' ? publicEnv.siteUrl : window.location.origin
    const directApi = createStoreApi({ apiUrl: publicEnv.apiUrl, publishableKey: key })
    // A request that finds the session gone tells every tab (the server already cleared the cookies).
    const onExpired = () => auth.notify()
    const memberApi = createStoreApi({
      apiUrl: publicEnv.apiUrl,
      publishableKey: key,
      member: { origin, onExpired },
    })
    const guestTokens = createTokenStore(key)
    const memberTokens = createMemberTokenStore(guestTokens, MEMBER_CART_TOKEN)
    const lock = browserLock()
    const make = (api: StoreApi, tokens: TokenStore) =>
      new CartController({ api, tokens, ...(lock ? { lock } : {}) })
    return {
      publishableKey: key,
      directApi,
      guestTokens,
      guest: { api: directApi, tokens: guestTokens, controller: make(directApi, guestTokens) },
      member: { api: memberApi, tokens: memberTokens, controller: make(memberApi, memberTokens) },
      accountApi: createAccountApi({ origin, onExpired }),
      authApi: createAuthApi({ apiUrl: publicEnv.apiUrl, publishableKey: key }),
    }
  }, [override, auth])

  const mode = signedIn ? 'member' : 'guest'
  const active = useMemo(
    () =>
      override
        ? { api: override.api, tokens: override.tokens, controller: override.controller }
        : parts?.[mode],
    [override, parts, mode],
  )
  const publishableKey = override?.publishableKey ?? parts?.publishableKey

  const track = useCallback(<T,>(job: Promise<T>): Promise<T> => {
    setBusy((n) => n + 1)
    return job.finally(() => setBusy((n) => n - 1))
  }, [])

  // A sign-in or sign-out (here, in another tab, or an expired session): forget what belonged
  // to the other state, and any checkout attempt (its key must not be replayed under another account).
  const lastSignedIn = useRef(signedIn)
  useEffect(() => {
    if (!publishableKey || lastSignedIn.current === signedIn) return
    lastSignedIn.current = signedIn
    createAttemptStore(publishableKey).finish()
    if (!signedIn) {
      clearDraft(publishableKey)
      queryClient.removeQueries({ queryKey: ['account'] })
      queryClient.removeQueries({ queryKey: cartKey(publishableKey, 'member') })
    }
    void queryClient.invalidateQueries({ queryKey: cartKey(publishableKey, mode) })
  }, [signedIn, mode, publishableKey, queryClient])

  const activeTokens = active?.tokens
  useEffect(() => {
    if (!publishableKey || !activeTokens) return
    const key = cartKey(publishableKey, mode)
    // A new token (another tab, a recovered cart) or none (spent): look again.
    return activeTokens.subscribe(() => {
      if (activeTokens.get() === null) queryClient.setQueryData(key, null)
      void queryClient.invalidateQueries({ queryKey: key })
    })
  }, [activeTokens, publishableKey, mode, queryClient])

  const guestTokensForSession = override?.guestTokens ?? override?.tokens ?? parts?.guestTokens
  const session = useMemo(
    () =>
      override?.session ??
      (guestTokensForSession
        ? createSessionClient({
            guestTokens: guestTokensForSession,
            auth,
            ...(publishableKey
              ? { pendingCheckout: () => guestCheckoutPending(publishableKey) }
              : {}),
          })
        : null),
    [override, guestTokensForSession, auth, publishableKey],
  )

  const value = useMemo<Ctx | null>(() => {
    if (!publishableKey || !active || !guestTokensForSession || !session) return null
    return {
      publishableKey,
      api: active.api,
      directApi: override?.directApi ?? parts?.directApi ?? active.api,
      controller: active.controller,
      tokens: active.tokens,
      guestTokens: guestTokensForSession,
      auth,
      signedIn,
      accountApi: (override?.accountApi ?? parts?.accountApi) as AccountApi,
      authApi: (override?.authApi ?? parts?.authApi) as AuthApi,
      session,
      features,
      queryClient,
      track,
    }
  }, [
    override,
    parts,
    active,
    publishableKey,
    guestTokensForSession,
    session,
    auth,
    signedIn,
    features,
    queryClient,
    track,
  ])
  return (
    <QueryClientProvider client={queryClient}>
      <CartContext.Provider value={value}>
        <BusyContext.Provider value={busy}>{children}</BusyContext.Provider>
      </CartContext.Provider>
    </QueryClientProvider>
  )
}

/** Null when the site has no publishable key. */
export function useCartContext(): Ctx | null {
  return useContext(CartContext)
}

function useHasToken(ctx: Ctx | null): boolean {
  return useSyncExternalStore(
    (cb) => (ctx ? ctx.tokens.subscribe(cb) : () => undefined),
    () => (ctx ? ctx.tokens.get() !== null : false),
    () => false,
  )
}

export type CartState = {
  /** `null` when the shopper has no cart. */
  cart: Cart | null
  status: 'idle' | 'loading' | 'error' | 'ready'
  error: unknown
  refetch: () => void
  hasToken: boolean
}

/** The cart, read only when a token exists. */
export function useCart(): CartState {
  const ctx = useContext(CartContext)
  const hasToken = useHasToken(ctx)
  const query = useQuery({
    queryKey: cartKey(ctx?.publishableKey ?? 'none', ctx?.signedIn ? 'member' : 'guest'),
    queryFn: () => (ctx as Ctx).controller.read(),
    enabled: Boolean(ctx) && hasToken,
  })
  if (!ctx || !hasToken)
    return { cart: null, status: 'ready', error: null, refetch: () => {}, hasToken }
  const status = query.isError ? 'error' : query.data === undefined ? 'loading' : 'ready'
  return {
    cart: query.data ?? null,
    status,
    error: query.error,
    refetch: () => void query.refetch(),
    hasToken,
  }
}

export type CartActions = {
  add(variantId: string, quantity: number): Promise<Cart>
  setQuantity(lineId: string, quantity: number): Promise<Cart | null>
  remove(lineId: string): Promise<Cart | null>
  applyCoupon(code: string): Promise<Cart>
  removeCoupon(): Promise<Cart | null>
  /** Put a cart we already have (recovered, or after a conflict) into the cache. */
  adopt(cart: Cart | null): void
  /** The shopper's order is placed: forget the cart in this browser. */
  forget(): void
}

/** Mutations: each one updates the cached cart from the answer and tells other tabs. */
export function useCartActions(): CartActions | null {
  const ctx = useContext(CartContext)
  return useMemo(() => {
    if (!ctx) return null
    const key = cartKey(ctx.publishableKey, ctx.signedIn ? 'member' : 'guest')
    const settle = async (job: Promise<Cart>): Promise<Cart | null> => {
      try {
        const cart = await ctx.track(job)
        ctx.queryClient.setQueryData(key, cart)
        ctx.tokens.bump()
        return cart
      } catch (error) {
        if (error instanceof CartGoneError) ctx.queryClient.setQueryData(key, null)
        throw error
      }
    }
    return {
      add: (variantId, quantity) =>
        settle(ctx.controller.add(variantId, quantity)) as Promise<Cart>,
      setQuantity: (lineId, quantity) => settle(ctx.controller.setQuantity(lineId, quantity)),
      remove: (lineId) => settle(ctx.controller.remove(lineId)),
      applyCoupon: (code) => settle(ctx.controller.applyCoupon(code)) as Promise<Cart>,
      removeCoupon: () => settle(ctx.controller.removeCoupon()),
      adopt: (cart) => ctx.queryClient.setQueryData(key, cart),
      forget: () => {
        ctx.tokens.clear()
        ctx.queryClient.setQueryData(key, null)
        // A signed-in shopper always has a cart (a new empty one after an order): ask for it.
        if (ctx.signedIn) void ctx.queryClient.invalidateQueries({ queryKey: key })
      },
    }
  }, [ctx])
}

/** Is a cart change on its way? */
export function useCartBusy(): boolean {
  return useContext(BusyContext) > 0
}
