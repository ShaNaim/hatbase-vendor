'use client'

import { Suspense } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useSearchParams } from 'next/navigation'
import { Link, usePathname } from '@/i18n/navigation'
import { routing, type Locale } from '@/i18n/routing'
import { cn } from '@/lib/utils'

function Toggle({ query, className }: { query: string; className?: string }) {
  const locale = useLocale() as Locale
  const t = useTranslations('Language')
  const pathname = usePathname() // without the locale prefix
  const target = routing.locales.find((l) => l !== locale) ?? routing.defaultLocale
  const href = query ? `${pathname}?${query}` : pathname

  return (
    <Link
      href={href}
      locale={target}
      lang={target}
      hrefLang={target}
      aria-label={t('switchTo', { language: t(target) })}
      className={cn(
        'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border-2 border-accent px-3 font-semibold text-accent no-underline hover:bg-accent hover:text-accent-foreground',
        className,
      )}
    >
      {t(target)}
    </Link>
  )
}

function WithQuery({ className }: { className?: string }) {
  return <Toggle query={useSearchParams().toString()} className={className} />
}

/** Switches language and keeps the current path and query string. */
export function LanguageToggle({ className }: { className?: string }) {
  return (
    // useSearchParams needs a Suspense boundary on statically rendered pages.
    <Suspense fallback={<Toggle query="" className={className} />}>
      <WithQuery className={className} />
    </Suspense>
  )
}
