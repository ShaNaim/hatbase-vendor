import type { Metadata } from 'next'
import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server'
import { AnnouncementBar } from '@/components/storefront/announcement-bar'
import { SiteFooter } from '@/components/storefront/site-footer'
import { SiteHeader } from '@/components/storefront/site-header'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { getCategories, getStoreInfo } from '@/features/catalog/api'
import { localise } from '@/features/catalog/localise'
import { buildNav } from '@/features/catalog/nav'
import { CartProvider } from '@/features/cart/provider'
import { isLocale, type Locale } from '@/i18n/routing'

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> }

/** A store that is down, paused or not connected must stay out of search results. */
export async function generateMetadata(): Promise<Metadata> {
  const info = await getStoreInfo()
  const hidden = !info.ok ? info.error.kind !== 'not_found' : info.data.maintenanceMode
  return hidden ? { robots: { index: false, follow: false } } : {}
}

export default async function StorefrontLayout({ children, params }: Props) {
  const { locale: rawLocale } = await params
  setRequestLocale(rawLocale)
  const locale = (isLocale(rawLocale) ? rawLocale : await getLocale()) as Locale
  const [t, infoResult, categoriesResult] = await Promise.all([
    getTranslations('Common'),
    getStoreInfo(),
    getCategories(),
  ])

  // Only these two take over the whole site. Other failures (no key, API down)
  // leave the plain shell so each page can explain itself.
  const blocked =
    (!infoResult.ok &&
      (infoResult.error.kind === 'suspended' || infoResult.error.kind === 'maintenance')) ||
    (infoResult.ok && infoResult.data.maintenanceMode)
  const info = infoResult.ok ? infoResult.data : undefined
  const nav = categoriesResult.ok && !blocked ? buildNav(categoriesResult.data, locale) : []

  const bar = info?.announcementBar
  const announcement =
    info && bar?.enabled ? localise(info.translations, locale, 'announcement', bar.text) : null

  return (
    <CartProvider features={{ wishlist: info?.features['wishlist.enabled'] === true }}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-md focus:bg-accent focus:px-4 focus:font-semibold focus:text-accent-foreground"
      >
        {t('skipToContent')}
      </a>
      {announcement && !blocked ? <AnnouncementBar text={announcement} url={bar?.url} /> : null}
      <SiteHeader {...(info ? { name: info.name, logo: info.logo } : {})} categories={nav} />
      <main id="main" className="flex-1">
        {blocked ? (
          <CatalogErrorScreen
            error={
              infoResult.ok || infoResult.error.kind === 'maintenance'
                ? { kind: 'maintenance' }
                : infoResult.error
            }
          />
        ) : (
          children
        )}
      </main>
      <SiteFooter info={blocked ? undefined : info} />
    </CartProvider>
  )
}
