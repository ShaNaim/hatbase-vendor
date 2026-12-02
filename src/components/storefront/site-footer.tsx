import { getLocale, getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { localise, localiseOr } from '@/features/catalog/localise'
import type { StoreInfo } from '@/features/catalog/types'
import { formatDate } from '@/lib/format'
import { safeExternalUrl } from '@/lib/safe-url'
import type { Locale } from '@/i18n/routing'
import { Brand } from './brand'
import { groupHours } from '@/features/catalog/hours'
import { HoursList } from './hours-list'

const POLICY_KINDS = ['returns', 'shipping', 'privacy', 'terms'] as const
const SOCIAL = [
  ['facebook', 'Facebook'],
  ['instagram', 'Instagram'],
  ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'],
  ['x', 'X'],
] as const

const headingClass = 'text-sm font-bold uppercase tracking-wide text-footer-muted'
const linkClass = 'inline-flex min-h-11 items-center underline-offset-4 hover:underline'

/** The footer. With no store info (API unreachable) it shows only the brand and the demo note. */
export async function SiteFooter({ info }: { info?: StoreInfo | undefined }) {
  const [t, locale] = await Promise.all([getTranslations('Footer'), getLocale() as Promise<Locale>])
  const common = await getTranslations('Common')
  const year = formatDate(new Date(), locale, { year: 'numeric' })

  const tagline = info ? localise(info.translations, locale, 'tagline', info.tagline) : null
  const policies = info
    ? POLICY_KINDS.filter((kind) =>
        localise(info.translations, locale, `policies.${kind}`, info.policies?.[kind]),
      )
    : []
  const pages = info?.pages ?? []
  const social = info
    ? SOCIAL.flatMap(([key, label]) => {
        const href = safeExternalUrl(info.social?.[key])
        return href ? [{ href, label }] : []
      })
    : []
  const hasHours = groupHours(info?.businessHours).length > 0
  const showBranding = !info?.theme?.removePlatformBranding

  return (
    <footer className="mt-auto bg-footer text-footer-foreground">
      <div
        className="stitch"
        style={{ ['--stitch-color' as string]: 'var(--color-footer-muted)' }}
        aria-hidden="true"
      />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Brand
              textClassName="text-footer-foreground"
              {...(info ? { name: info.name, logo: info.logo } : {})}
            />
            {tagline ? (
              <p className="mt-2 text-lg font-semibold" lang={tagline.lang}>
                {tagline.text}
              </p>
            ) : null}
            <p className="mt-3 text-footer-muted">{t('demoNote')}</p>
          </div>

          {info ? (
            <>
              <nav aria-labelledby="footer-links">
                <h2 id="footer-links" className={headingClass}>
                  {policies.length > 0 ? t('policies') : t('pages')}
                </h2>
                <ul className="mt-2">
                  {policies.map((kind) => (
                    <li key={kind}>
                      <Link href={`/policies/${kind}`} className={linkClass}>
                        {t(kind)}
                      </Link>
                    </li>
                  ))}
                </ul>
                {pages.length > 0 ? (
                  <>
                    {policies.length > 0 ? (
                      <h2 className={`${headingClass} mt-4`}>{t('pages')}</h2>
                    ) : null}
                    <ul className="mt-2">
                      {pages.map((p) => {
                        const title = localiseOr(p.translations, locale, 'title', p.title)
                        return (
                          <li key={p.slug}>
                            <Link href={`/pages/${p.slug}`} lang={title.lang} className={linkClass}>
                              {title.text}
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                ) : null}
              </nav>

              <div>
                <h2 className={headingClass}>{t('contact')}</h2>
                <ul className="mt-2">
                  <li>
                    <Link href="/contact" className={linkClass}>
                      {t('contactUs')}
                    </Link>
                  </li>
                  <li>
                    <Link href="/track" className={linkClass}>
                      {t('trackOrder')}
                    </Link>
                  </li>
                </ul>
                {social.length > 0 ? (
                  <>
                    <h2 className={`${headingClass} mt-4`}>{t('follow')}</h2>
                    <ul className="mt-2">
                      {social.map((s) => (
                        <li key={s.label}>
                          <a href={s.href} rel="noopener noreferrer" className={linkClass}>
                            {s.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>

              {hasHours ? (
                <div>
                  <h2 className={headingClass}>{t('hours')}</h2>
                  <HoursList
                    hours={info.businessHours}
                    closedKey="Footer.closed"
                    className="mt-2"
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="mt-8 flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-footer-muted/40 pt-4 text-sm text-footer-muted">
          <p>{t('copyrightShort', { year, name: info?.name ?? common('brand') })}</p>
          {showBranding ? <p>{common('poweredBy')}</p> : null}
        </div>
      </div>
    </footer>
  )
}
