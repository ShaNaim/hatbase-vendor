import { safeExternalUrl } from '@/lib/safe-url'

/**
 * Where to send the shopper to pay. Only a plain http(s) address from the API is
 * followed: anything else (javascript:, data:, a relative path) is refused.
 */
export function paymentRedirect(url: unknown): string | null {
  return safeExternalUrl(url)
}
