import { getTranslations } from 'next-intl/server'
import { Search } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import type { NavCategory } from '@/features/catalog/nav'
import type { ApiImage } from '@/features/catalog/types'
import { AccountLink } from '@/components/account/account-link'
import { CartLink } from '@/components/commerce/cart-link'
import { Brand } from './brand'
import { LanguageToggle } from './language-toggle'
import { MobileNav } from './mobile-nav'
import { SearchForm } from './search-form'

type Props = { name?: string; logo?: ApiImage | null; categories: NavCategory[] }

export async function SiteHeader({ name, logo, categories }: Props) {
  const t = await getTranslations('Nav')
  const linkClass =
    'inline-flex min-h-11 items-center px-3 font-semibold no-underline hover:text-primary'
  return (
    <header className="relative border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Brand name={name} logo={logo} />
        <div className="flex items-center gap-2">
          <nav aria-label={t('primary')} className="hidden lg:block">
            <ul className="flex items-center">
              <li>
                <Link href="/shop" className={linkClass}>
                  {t('shop')}
                </Link>
              </li>
              {categories.map((c) => (
                <li key={c.slug} className="group relative">
                  <Link href={`/category/${c.slug}`} lang={c.lang} className={linkClass}>
                    {c.name}
                  </Link>
                  {c.children.length > 0 ? (
                    <ul className="invisible absolute start-0 top-full z-30 min-w-56 rounded-md border border-border bg-background p-1 shadow-lg group-focus-within:visible group-hover:visible">
                      {c.children.map((child) => (
                        <li key={child.slug}>
                          <Link
                            href={`/category/${child.slug}`}
                            lang={child.lang}
                            className="flex min-h-11 items-center rounded-sm px-3 no-underline hover:bg-surface"
                          >
                            {child.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </nav>
          <SearchForm id="header-search" className="hidden w-52 lg:flex" />
          <Link
            href="/search"
            className="inline-flex size-11 items-center justify-center rounded-md hover:bg-surface lg:hidden"
          >
            <Search className="size-5" aria-hidden />
            <span className="sr-only">{t('search')}</span>
          </Link>
          <AccountLink />
          <CartLink />
          <LanguageToggle />
          <MobileNav categories={categories} />
        </div>
      </div>
      <div className="stitch" aria-hidden="true" />
    </header>
  )
}
