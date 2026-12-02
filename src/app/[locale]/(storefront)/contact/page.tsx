import type { Metadata } from 'next'
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Breadcrumbs } from '@/components/storefront/breadcrumbs'
import { HoursList } from '@/components/storefront/hours-list'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { buttonVariants } from '@/components/ui/button'
import { getStoreInfo } from '@/features/catalog/api'
import { groupHours } from '@/features/catalog/hours'
import { asLocale, pageMetadata } from '@/features/catalog/page-meta'
import { localiseDigits } from '@/lib/format'
import { mailtoLink, safeExternalUrl, telLink, whatsappLink } from '@/lib/safe-url'

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale)
  if (!locale) return {}
  const t = await getTranslations({ locale, namespace: 'Contact' })
  return pageMetadata({ locale, path: '/contact', title: t('title'), description: t('lead') })
}

export default async function ContactPage({ params }: Props) {
  const locale = asLocale((await params).locale)
  if (!locale) notFound()
  setRequestLocale(locale)
  const info = await getStoreInfo()
  if (!info.ok) return <CatalogErrorScreen error={info.error} />

  const [t, home] = await Promise.all([getTranslations('Contact'), getTranslations('Common')])
  const c = info.data.contact
  const whatsapp = whatsappLink(c?.whatsapp)
  const tel = telLink(c?.phone)
  const mail = mailtoLink(c?.email)
  const map = safeExternalUrl(c?.mapsUrl)
  const address = c?.address?.trim()
  const hasHours = groupHours(info.data.businessHours).length > 0
  const anything = whatsapp || tel || mail || address || map || hasHours
  const rowClass = 'flex gap-3'
  const iconClass = 'mt-1 size-5 shrink-0 text-accent'
  const digits = (text: string) => localiseDigits(text, locale)

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Breadcrumbs
        items={[
          { name: home('home'), href: '/' },
          { name: t('title'), href: null },
        ]}
      />
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      <p className="mt-3 text-muted-foreground">{t('lead')}</p>

      {anything ? (
        <div className="mt-6 grid gap-6">
          {whatsapp ? (
            <a
              href={whatsapp}
              rel="noopener noreferrer"
              className={`${buttonVariants({ size: 'lg' })} w-fit no-underline`}
            >
              <MessageCircle aria-hidden />
              {t('whatsapp')}
            </a>
          ) : null}
          <ul className="grid gap-4">
            {tel ? (
              <li className={rowClass}>
                <Phone className={iconClass} aria-hidden />
                <div>
                  <p className="font-semibold">{t('phone')}</p>
                  <a href={tel} className="inline-flex min-h-11 items-center underline">
                    {digits(c?.phone ?? '')}
                  </a>
                </div>
              </li>
            ) : null}
            {mail ? (
              <li className={rowClass}>
                <Mail className={iconClass} aria-hidden />
                <div>
                  <p className="font-semibold">{t('email')}</p>
                  <a href={mail} className="inline-flex min-h-11 items-center break-all underline">
                    {c?.email}
                  </a>
                </div>
              </li>
            ) : null}
            {address || map ? (
              <li className={rowClass}>
                <MapPin className={iconClass} aria-hidden />
                <div>
                  <p className="font-semibold">{t('address')}</p>
                  {address ? <p lang="en">{address}</p> : null}
                  {map ? (
                    <a
                      href={map}
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center underline"
                    >
                      {t('map')}
                    </a>
                  ) : null}
                </div>
              </li>
            ) : null}
            {hasHours ? (
              <li className={rowClass}>
                <Clock className={iconClass} aria-hidden />
                <div className="min-w-0 flex-1 sm:max-w-xs">
                  <h2 className="font-semibold">{t('hours')}</h2>
                  <HoursList hours={info.data.businessHours} closedKey="Contact.closed" />
                </div>
              </li>
            ) : null}
          </ul>
        </div>
      ) : (
        <p className="mt-6">{t('none')}</p>
      )}
    </div>
  )
}
