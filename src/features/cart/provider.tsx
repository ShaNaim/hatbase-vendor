'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { publicEnv } from '@/lib/env/public'
import { createStoreApi, type StoreApi } from './api'
import { browserLock, CartController, CartGoneError } from './controller'
import { createTokenStore, type TokenStore } from './token-store'
import type { Cart } from './types'

type Ctx = {
  publishableKey: string
  api: StoreApi
  controller: CartController
  tokens: TokenStore
  queryClient: QueryClient
  track: <T>(job: Promise<T>) => Promise<T>
}

const CartContext = createContext<Ctx | null>(null)
/** How many cart changes are on their way. */
const BusyContext = createContext(0)

export const cartKey = (publishableKey: string) => ['cart', publishableKey] as const

export type CartProviderProps = {
  children: ReactNode
  /** For tests: use these instead of building them from the environment. */
  override?: Pick<Ctx, 'publishableKey' | 'api' | 'controller' | 'tokens'> & {
    queryClient?: QueryClient
  }
}

/**
 * TanStack Query and the cart controller for the storefront. It makes no request by
 * itself: the cart is read only when a cart token exists in this browser.
 */
export function CartProvider({ children, override }: CartProviderProps) {
  const [queryClient] = useState(
    () =>
      override?.queryClient ??
      new QueryClient({
        defaultOptions: { queries: { refetchOnWindowFocus: true, staleTime: 15_000, retry: 1 } },
      }),
  )
  const [busy, setBusy] = useState(0)
  const parts = useMemo(() => {
    if (override) return override
    const key = publicEnv.publishableKey
    if (!key) return null
    const api = createStoreApi({ apiUrl: publicEnv.apiUrl, publishableKey: key })
    const tokens = createTokenStore(key)
    const lock = browserLock()
    return {
      publishableKey: key,
      api,
      tokens,
      controller: new CartController({ api, tokens, ...(lock ? { lock } : {}) }),
    }
  }, [override])

  const track = useCallback(<T,>(job: Promise<T>): Promise<T> => {
    setBusy((n) => n + 1)
    return job.finally(() => setBusy((n) => n - 1))
  }, [])

  useEffect(() => {
    if (!parts) return
    const key = cartKey(parts.publishableKey)
    // A new token (another tab, a recovered cart) or none (spent): look again.
    return parts.tokens.subscribe(() => {
      if (parts.tokens.get() === null) queryClient.setQueryData(key, null)
      void queryClient.invalidateQueries({ queryKey: key })
    })
  }, [parts, queryClient])

  const value = useMemo<Ctx | null>(
    () => (parts ? { ...parts, queryClient, track } : null),
    [parts, queryClient, track],
  )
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
    queryKey: cartKey(ctx?.publishableKey ?? 'none'),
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
    const key = cartKey(ctx.publishableKey)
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
      },
    }
  }, [ctx])
}

/** Is a cart change on its way? */
export function useCartBusy(): boolean {
  return useContext(BusyContext) > 0
}
