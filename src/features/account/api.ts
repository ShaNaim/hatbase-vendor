import { memberFetch } from '@/features/cart/api'
import { makeClient, PUBLISHABLE_KEY_HEADER, type StorePaths } from '@/lib/haatbase/client'
import { unwrap } from '@/lib/haatbase/errors'
import type { AddressInput, ProfileInput } from './types'

export type AccountApiOptions = {
  origin: string
  fetch?: typeof fetch
  onExpired?: () => void
  timeoutMs?: number
}

/**
 * The signed-in shopper's own data, through this site's `/api/store` proxy (the access
 * token is in an httpOnly cookie, so the browser cannot call the API for these).
 */
export function createAccountApi(options: AccountApiOptions) {
  const rawFetch: typeof fetch = (input, init) => (options.fetch ?? globalThis.fetch)(input, init)
  const client = makeClient<StorePaths>(
    `${options.origin}/api`,
    {},
    memberFetch(options.origin, rawFetch, options.onExpired),
  )
  const signal = () => AbortSignal.timeout(options.timeoutMs ?? 20_000)
  return {
    async me() {
      return (await unwrap(client.GET('/v1/store/me', { signal: signal() }))).data
    },
    async updateMe(body: ProfileInput) {
      return (await unwrap(client.PATCH('/v1/store/me', { body, signal: signal() }))).data
    },
    async addresses() {
      return (await unwrap(client.GET('/v1/store/me/addresses', { signal: signal() }))).data
    },
    async createAddress(body: AddressInput) {
      return (await unwrap(client.POST('/v1/store/me/addresses', { body, signal: signal() }))).data
    },
    async updateAddress(id: string, body: Partial<AddressInput>) {
      return (
        await unwrap(
          client.PATCH('/v1/store/me/addresses/{id}', {
            params: { path: { id } },
            body,
            signal: signal(),
          }),
        )
      ).data
    },
    async deleteAddress(id: string) {
      await unwrap(
        client.DELETE('/v1/store/me/addresses/{id}', {
          params: { path: { id } },
          signal: signal(),
        }),
      )
    },
    async orders(cursor?: string) {
      return unwrap(
        client.GET('/v1/store/me/orders', {
          params: { query: { limit: 10, ...(cursor ? { cursor } : {}) } },
          signal: signal(),
        }),
      )
    },
    async wishlist(cursor?: string) {
      return unwrap(
        client.GET('/v1/store/me/wishlist', {
          params: { query: { limit: 50, ...(cursor ? { cursor } : {}) } },
          signal: signal(),
        }),
      )
    },
    async addToWishlist(productId: string) {
      await unwrap(client.POST('/v1/store/me/wishlist', { body: { productId }, signal: signal() }))
    },
    async removeFromWishlist(productId: string) {
      await unwrap(
        client.DELETE('/v1/store/me/wishlist/{productId}', {
          params: { path: { productId } },
          signal: signal(),
        }),
      )
    },
  }
}
export type AccountApi = ReturnType<typeof createAccountApi>

export type AuthApiOptions = {
  apiUrl: string
  publishableKey: string
  fetch?: typeof fetch
}

/**
 * The calls that return no tokens go straight from the browser with the publishable key
 * (the API limits by caller IP, so they must not share our server's address).
 */
export function createAuthApi(options: AuthApiOptions) {
  const client = makeClient<StorePaths>(
    options.apiUrl,
    { [PUBLISHABLE_KEY_HEADER]: options.publishableKey },
    (request) => (options.fetch ?? globalThis.fetch)(request),
  )
  const signal = () => AbortSignal.timeout(20_000)
  return {
    async requestOtp(phone: string) {
      await unwrap(client.POST('/v1/store/auth/otp/request', { body: { phone }, signal: signal() }))
    },
    async forgotPassword(email: string, returnUrl: string) {
      await unwrap(
        client.POST('/v1/store/auth/password/forgot', {
          body: { email, returnUrl },
          signal: signal(),
        }),
      )
    },
    async resetPassword(token: string, password: string) {
      await unwrap(
        client.POST('/v1/store/auth/password/reset', {
          body: { token, password },
          signal: signal(),
        }),
      )
    },
    async verifyEmail(token: string) {
      await unwrap(
        client.POST('/v1/store/auth/email/verify', { body: { token }, signal: signal() }),
      )
    },
  }
}
export type AuthApi = ReturnType<typeof createAuthApi>
