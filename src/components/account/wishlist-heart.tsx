'use client'

import { useState } from 'react'
import { Heart as HeartIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCartContext } from '@/features/cart/provider'
import { useWishlist } from '@/features/account/wishlist'
import { usePathname, useRouter } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

/**
 * The heart on a product card and page. Signed-out shoppers are sent to sign-in and come
 * back (the safe `next` is checked again by the server); the page itself stays static.
 */
export function WishlistHeart(props: { productId: string; title: string; className?: string }) {
  const ctx = useCartContext()
  // No store key, or a plan without wishlists: no heart (and no request).
  if (!ctx?.features.wishlist) return null
  return <WishlistHeartButton {...props} />
}

function WishlistHeartButton({
  productId,
  title,
  className,
}: {
  productId: string
  title: string
  className?: string
}) {
  const t = useTranslations('Account')
  const router = useRouter()
  const pathname = usePathname()
  const { signedIn, has, toggle } = useWishlist()
  const [pending, setPending] = useState(false)
  const on = signedIn && has(productId)

  async function click() {
    if (!signedIn) {
      const here = pathname + window.location.search
      router.push(`/account/login?next=${encodeURIComponent(here)}`)
      return
    }
    setPending(true)
    try {
      await toggle(productId)
    } catch {
      // The heart already went back; the next try shows the reason on the wishlist page.
    } finally {
      setPending(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void click()}
      disabled={pending}
      aria-pressed={signedIn ? on : undefined}
      aria-label={
        !signedIn
          ? t('heartSignIn', { title })
          : on
            ? t('heartRemove', { title })
            : t('heartAdd', { title })
      }
      className={cn(
        'relative z-10 inline-flex size-11 items-center justify-center rounded-full bg-background/90 text-foreground shadow hover:text-primary disabled:opacity-60',
        className,
      )}
    >
      <HeartIcon className={cn('size-5', on && 'fill-current text-primary')} aria-hidden />
    </button>
  )
}
