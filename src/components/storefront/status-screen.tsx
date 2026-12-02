import { Clock, PlugZap, ServerCrash, ShieldAlert, Wrench } from 'lucide-react'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { buttonVariants } from '@/components/ui/button'
import type { CatalogError } from '@/features/catalog/errors'
import { Link } from '@/i18n/navigation'

const ICONS = {
  not_connected: PlugZap,
  suspended: ShieldAlert,
  maintenance: Wrench,
  unavailable: ServerCrash,
  rate_limited: Clock,
} as const

type ScreenKind = keyof typeof ICONS

const KEYS = {
  not_connected: ['notConnectedTitle', 'notConnectedBody'],
  suspended: ['suspendedTitle', 'suspendedBody'],
  maintenance: ['maintenanceTitle', 'maintenanceBody'],
  unavailable: ['unavailableTitle', 'unavailableBody'],
  rate_limited: ['rateLimitedTitle', 'rateLimitedBody'],
} as const

/**
 * What a page shows when the API call behind it failed. A missing thing is a
 * real 404 (`notFound()`); everything else is a screen that is never cached
 * (these pages render per request) and is kept out of search engines.
 */
export async function CatalogErrorScreen({
  error,
  heading: Heading = 'h1',
}: {
  error: CatalogError
  /** `h2` when the page around it already has its own h1. */
  heading?: 'h1' | 'h2'
}) {
  if (error.kind === 'not_found' || error.kind === 'bad_request') notFound()
  const kind: ScreenKind = error.kind
  const t = await getTranslations('Status')
  const Icon = ICONS[kind]
  const [titleKey, bodyKey] = KEYS[kind]
  const canRetry = kind === 'unavailable' || kind === 'rate_limited'

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-20">
      <meta name="robots" content="noindex, nofollow" />
      <div className="kantha-card" role="status">
        <div className="relative flex gap-4">
          <Icon className="mt-1 size-6 shrink-0 text-accent" aria-hidden />
          <div>
            <Heading className="text-2xl font-bold sm:text-3xl">{t(titleKey)}</Heading>
            <p className="mt-2 text-muted-foreground">{t(bodyKey)}</p>
            {error.kind === 'unavailable' && error.requestId ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {t('reference', { id: error.requestId })}
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-3">
              {canRetry ? (
                // An empty href reloads this very URL, so retry works without JavaScript.
                <a href="" className={`${buttonVariants()} no-underline`}>
                  {t('retry')}
                </a>
              ) : null}
              {kind === 'not_connected' ? (
                <Link
                  href="/get-started"
                  className={`${buttonVariants({ variant: 'outline' })} no-underline`}
                >
                  {t('notConnectedGetStarted')}
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
