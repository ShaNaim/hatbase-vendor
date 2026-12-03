'use client'

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button, buttonVariants } from '@/components/ui/button'
import { useCartActions, useCartContext } from '@/features/cart/provider'
import { Link, useRouter } from '@/i18n/navigation'

/**
 * The link in an abandoned-cart email. Email scanners open links, and the API's link works
 * once, so nothing happens until the shopper presses the button. The token is moved out
 * of the address bar at once (history, referrers, screenshots) and kept only in memory.
 */
export function RecoverView() {
  const t = useTranslations('Recover')
  const ctx = useCartContext()
  const actions = useCartActions()
  const errors = useErrorText()
  const router = useRouter()
  const locale = useLocale()
  // null: no token in the address (or already used); undefined: not read yet.
  const [token, setToken] = useState<string | null | undefined>(undefined)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alertRef = useRef<HTMLDivElement>(null)

  // Read once after hydration, then take the token out of the address bar.
  useEffect(() => {
    const url = new URL(window.location.href)
    const found = url.searchParams.get('token')
    if (found) {
      url.searchParams.delete('token')
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(found)
  }, [])
  useEffect(() => {
    if (error) alertRef.current?.focus()
  }, [error])

  async function restore() {
    if (!ctx || !token || pending) return
    setPending(true)
    setError(null)
    try {
      const { cart, token: fresh } = await ctx.api.recover(token)
      setToken(null)
      // A guest cart's new token belongs to the browser's guest slot, whoever is signed in.
      if (fresh) ctx.guestTokens.set(fresh)
      actions?.adopt(cart)
      ctx.tokens.bump()
      router.push('/cart')
    } catch (e) {
      setError(errors.of(e))
      setPending(false)
    }
  }

  if (token === undefined) return null
  if (!ctx) return <p className="mt-6">{t('noKey')}</p>
  if (!token && !pending) {
    return (
      <section className="mt-6 max-w-xl" role="status">
        <h2 className="text-2xl font-bold">{t('noTokenTitle')}</h2>
        <p className="mt-2 text-muted-foreground">{t('noTokenBody')}</p>
        <Link href="/cart" className={`${buttonVariants({ size: 'lg' })} mt-5 no-underline`}>
          {t('toCart')}
        </Link>
      </section>
    )
  }
  return (
    <section className="mt-6 max-w-xl">
      <h2 className="text-2xl font-bold">{t('readyTitle')}</h2>
      <p className="mt-2">{t('readyBody')}</p>
      <p className="mt-2 text-sm text-muted-foreground">{t('replaceNote')}</p>
      <div ref={alertRef} tabIndex={-1} role="alert" className="mt-3 outline-none">
        {error ? (
          <>
            <p className="font-semibold text-destructive">{error}</p>
            <Link href="/shop" lang={locale} className="mt-2 inline-block underline">
              {t('toShop')}
            </Link>
          </>
        ) : null}
      </div>
      {error ? null : (
        <Button
          type="button"
          size="lg"
          className="mt-4"
          onClick={() => void restore()}
          disabled={pending}
        >
          {pending ? t('restoring') : t('restore')}
        </Button>
      )}
    </section>
  )
}
