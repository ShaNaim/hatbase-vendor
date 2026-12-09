'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Heart, LogOut, MapPin, Package, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCartContext } from '@/features/cart/provider'
import { Link, usePathname, useRouter } from '@/i18n/navigation'
import { cn } from '@/lib/utils'
import { Notice } from './fields'

/**
 * The frame of the signed-in pages: a small menu and a guard. The server already sent a
 * signed-out shopper to sign-in; this catches the session ending while the page is open
 * (expired, signed out in another tab).
 */
export function AccountShell({ children, wishlist }: { children: ReactNode; wishlist: boolean }) {
  const t = useTranslations('Account')
  const ctx = useCartContext()
  const pathname = usePathname()
  const router = useRouter()
  const signedIn = useSyncExternalStore(
    (cb) => (ctx ? ctx.auth.subscribe(cb) : () => undefined),
    () => (ctx ? ctx.auth.isSignedIn() : false),
    () => true, // the server only renders this page for someone with a session cookie
  )

  // Set while this page signs the shopper out, so the guard does not send them to sign-in.
  const leaving = useRef(false)
  useEffect(() => {
    if (!ctx) return
    const check = () => {
      if (!ctx.auth.isSignedIn() && !leaving.current)
        router.replace(`/account/login?next=${encodeURIComponent(pathname)}`)
    }
    check()
    return ctx.auth.subscribe(check)
  }, [ctx, pathname, router])

  const [signingOut, setSigningOut] = useState(false)
  const [problem, setProblem] = useState(false)
  async function signOut() {
    if (!ctx) return
    setSigningOut(true)
    setProblem(false)
    leaving.current = true
    try {
      await ctx.session.signOut()
      router.replace('/')
    } catch {
      leaving.current = false
      setProblem(true)
      setSigningOut(false)
    }
  }

  const items = [
    { href: '/account', label: t('navProfile'), Icon: User },
    { href: '/account/orders', label: t('navOrders'), Icon: Package },
    { href: '/account/addresses', label: t('navAddresses'), Icon: MapPin },
    ...(wishlist ? [{ href: '/account/wishlist', label: t('navWishlist'), Icon: Heart }] : []),
  ]
  const current = (href: string) =>
    href === '/account' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)

  if (!ctx) {
    return (
      <section className="mt-6 max-w-xl" role="status">
        <h2 className="text-2xl font-bold">{t('noKeyTitle')}</h2>
        <p className="mt-2 text-muted-foreground">{t('noKeyBody')}</p>
      </section>
    )
  }
  if (!signedIn) {
    return (
      <p role="status" aria-busy="true" className="mt-8 text-muted-foreground">
        {t('loading')}
      </p>
    )
  }
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[14rem_1fr]">
      <nav aria-label={t('menuLabel')}>
        <ul className="flex flex-wrap gap-2 lg:flex-col">
          {items.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={current(href) ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 w-full items-center gap-2 rounded-md px-3 font-semibold no-underline hover:bg-surface',
                  current(href) && 'bg-surface text-primary',
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
          <li>
            <Button
              type="button"
              variant="ghost"
              className="w-full justify-start"
              onClick={() => void signOut()}
              disabled={signingOut}
            >
              <LogOut aria-hidden />
              {signingOut ? t('signingOut') : t('signOut')}
            </Button>
          </li>
        </ul>
        <div className="mt-2 empty:hidden">
          {problem ? (
            <Notice tone="error" role="alert">
              {t('signOutError')}
            </Notice>
          ) : null}
        </div>
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
