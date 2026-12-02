import { Clock, PlugZap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { setRequestLocale } from 'next-intl/server'
import { use } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { publicEnv } from '@/lib/env/public'

type Props = { params: Promise<{ locale: string }> }

const crafts = ['clay', 'jute', 'kantha'] as const

export default function HomePage({ params }: Props) {
  const { locale } = use(params)
  setRequestLocale(locale)
  const t = useTranslations('Home')
  const connected = Boolean(publicEnv.publishableKey)
  const StatusIcon = connected ? Clock : PlugZap

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
        <p className="font-semibold text-primary">{t('eyebrow')}</p>
        <h1 className="mt-2 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
          {t('title')}
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted-foreground">{t('lead')}</p>

        <div className="kantha-card mt-10 max-w-2xl" role="status">
          <div className="relative flex gap-4">
            <StatusIcon className="mt-1 size-6 shrink-0 text-accent" aria-hidden />
            <div>
              <h2 className="text-xl font-bold">
                {connected ? t('opensLaterTitle') : t('notConnectedTitle')}
              </h2>
              <p className="mt-1 text-muted-foreground">
                {connected ? t('opensLaterBody') : t('notConnectedBody')}
              </p>
              {connected ? null : (
                <Link
                  href="/get-started"
                  className={`${buttonVariants({ variant: 'outline' })} mt-4 no-underline`}
                >
                  {t('notConnectedGetStarted')}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 className="text-2xl font-bold">{t('craftsHeading')}</h2>
          <div className="stitch mt-3 w-24" aria-hidden="true" />
          <ul className="mt-8 grid gap-6 sm:grid-cols-3">
            {crafts.map((craft) => (
              <li key={craft} className="flex gap-4">
                <div className="stitch-v shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="text-xl font-bold">{t(`${craft}Title`)}</h3>
                  <p className="mt-1 text-muted-foreground">{t(`${craft}Body`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  )
}
