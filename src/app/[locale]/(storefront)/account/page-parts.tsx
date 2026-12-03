import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { asLocale } from '@/features/catalog/page-meta'
import type { Locale } from '@/i18n/routing'

/** Every account page is about one person: never indexed, never cached. */
export async function accountMetadata(
  params: Promise<{ locale: string }>,
  titleKey: string,
): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Account' })
  return { title: t(titleKey as never), robots: { index: false, follow: false } }
}

export async function accountLocale(params: Promise<{ locale: string }>): Promise<Locale> {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  return locale
}

export function AccountPage({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {title ? (
        <>
          <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
          <div className="stitch mt-3 w-24" aria-hidden="true" />
        </>
      ) : null}
      {children}
    </div>
  )
}
