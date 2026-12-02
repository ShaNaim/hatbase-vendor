import { useLocale, useTranslations } from 'next-intl'
import { formatDate } from '@/lib/format'
import type { Locale } from '@/i18n/routing'
import { Brand } from './brand'

export function SiteFooter() {
  const t = useTranslations('Footer')
  const locale = useLocale() as Locale
  const year = formatDate(new Date(), locale, { year: 'numeric' })

  return (
    <footer className="mt-auto bg-footer text-footer-foreground">
      <div
        className="stitch"
        style={{ ['--stitch-color' as string]: 'var(--color-footer-muted)' }}
        aria-hidden="true"
      />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Brand textClassName="text-footer-foreground" />
        <p className="mt-2 text-lg font-semibold">{t('tagline')}</p>
        <p className="mt-4 max-w-2xl text-footer-muted">{t('demoNote')}</p>
        <p className="mt-6 text-sm text-footer-muted">{t('copyright', { year: year })}</p>
      </div>
    </footer>
  )
}
