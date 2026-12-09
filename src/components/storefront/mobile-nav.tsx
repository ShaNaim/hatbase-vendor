'use client'

import { useEffect, useId, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link, usePathname } from '@/i18n/navigation'
import { Button } from '@/components/ui/button'
import { AccountLink } from '@/components/account/account-link'
import type { NavCategory } from '@/features/catalog/nav'

const itemClass =
  'flex min-h-12 items-center text-lg font-semibold no-underline aria-[current=page]:text-primary'

export function MobileNav({ categories }: { categories: NavCategory[] }) {
  const t = useTranslations('Nav')
  const pathname = usePathname()
  // The menu is open only for the page it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  const setOpen = (next: boolean | ((v: boolean) => boolean)) => {
    const value = typeof next === 'function' ? next(open) : next
    setOpenOn(value ? pathname : null)
  }
  const panelId = useId()

  // Escape closes it.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenOn(null)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="lg:hidden">
      <Button
        variant="ghost"
        size="icon"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? t('closeMenu') : t('openMenu')}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X aria-hidden /> : <Menu aria-hidden />}
      </Button>
      <nav
        id={panelId}
        aria-label={t('primary')}
        hidden={!open}
        className="absolute inset-x-0 top-full z-20 max-h-[80vh] overflow-y-auto border-b border-border bg-background px-4 pb-3"
      >
        <ul>
          <li>
            <Link
              href="/"
              aria-current={pathname === '/' ? 'page' : undefined}
              className={itemClass}
            >
              {t('home')}
            </Link>
          </li>
          <li>
            <Link
              href="/shop"
              aria-current={pathname === '/shop' ? 'page' : undefined}
              className={itemClass}
            >
              {t('allProducts')}
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/category/${c.slug}`}
                lang={c.lang}
                aria-current={pathname === `/category/${c.slug}` ? 'page' : undefined}
                className={itemClass}
              >
                {c.name}
              </Link>
              {c.children.length > 0 ? (
                <ul className="ms-4 border-s-2 border-border ps-3">
                  {c.children.map((child) => (
                    <li key={child.slug}>
                      <Link
                        href={`/category/${child.slug}`}
                        lang={child.lang}
                        aria-current={pathname === `/category/${child.slug}` ? 'page' : undefined}
                        className="flex min-h-11 items-center no-underline aria-[current=page]:text-primary"
                      >
                        {child.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
          <li className="mt-2 border-t border-border pt-2 sm:hidden">
            <AccountLink variant="menu" />
          </li>
        </ul>
      </nav>
    </div>
  )
}
