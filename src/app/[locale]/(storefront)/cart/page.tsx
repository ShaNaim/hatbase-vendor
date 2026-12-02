import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { CartView } from '@/components/commerce/cart-view'
import { asLocale } from '@/features/catalog/page-meta'

type Props = { params: Promise<{ locale: string }> }

/** One shopper's cart: never indexed, never cached (the page itself holds no shopper data). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Cart' })
  return { title: t('title'), robots: { index: false, follow: false } }
}

export default async function CartPage({ params }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  return <CartView />
}
