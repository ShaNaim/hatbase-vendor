'use client'

import { useSyncExternalStore } from 'react'
import { User } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCartContext } from '@/features/cart/provider'
import { Link } from '@/i18n/navigation'

/**
 * The header's account link. The page is static and cached, so it cannot know who is looking:
 * the link is always there, and once the browser has the (token-free) hint cookie it adds
 * the first name. Signed-out shoppers land on the sign-in page by following it.
 */
export function AccountLink() {
  const t = useTranslations('Nav')
  const ctx = useCartContext()
  const name = useSyncExternalStore(
    (cb) => (ctx ? ctx.auth.subscribe(cb) : () => undefined),
    () => (ctx ? (ctx.auth.isSignedIn() ? (ctx.auth.name() ?? '') : null) : null),
    () => null,
  )
  const signedIn = name !== null
  return (
    <Link
      href="/account"
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 hover:bg-surface"
    >
      <User className="size-5" aria-hidden />
      {signedIn && name ? (
        <span
          aria-hidden="true"
          className="hidden max-w-24 truncate text-sm font-semibold xl:inline"
        >
          {name}
        </span>
      ) : null}
      <span className="sr-only">
        {signedIn && name ? t('accountName', { name }) : signedIn ? t('account') : t('signIn')}
      </span>
    </Link>
  )
}
