import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Brand } from './brand'
import { LanguageToggle } from './language-toggle'
import { MobileNav } from './mobile-nav'
import { navItems } from './nav'

export function SiteHeader() {
  const t = useTranslations('Nav')
  return (
    <header className="relative border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <Brand />
        <div className="flex items-center gap-2">
          <nav aria-label={t('primary')} className="hidden md:block">
            <ul className="flex items-center gap-2">
              {navItems.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center px-3 font-semibold no-underline hover:text-primary"
                  >
                    {t(item.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <LanguageToggle />
          <MobileNav />
        </div>
      </div>
      <div className="stitch" aria-hidden="true" />
    </header>
  )
}
