'use client'

import { useCartContext } from '@/features/cart/provider'

/** The shopper session for components: null when the site has no store key. */
export function useAccount() {
  const ctx = useCartContext()
  if (!ctx) return null
  return {
    ctx,
    signedIn: ctx.signedIn,
    name: ctx.auth.name(),
    session: ctx.session,
    accountApi: ctx.accountApi,
    authApi: ctx.authApi,
    queryClient: ctx.queryClient,
    publishableKey: ctx.publishableKey,
  }
}
