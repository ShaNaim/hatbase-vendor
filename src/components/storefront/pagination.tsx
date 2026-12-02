import { useTranslations } from 'next-intl'
import { buttonVariants } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'

/**
 * Keyset pagination as plain links: the API gives only a "next" cursor, so the
 * choices are "Next page" and "Back to the first page". No script is needed.
 */
export function Pagination({
  nextHref,
  startHref,
}: {
  /** Link to the next page, or null on the last page. */
  nextHref: string | null
  /** Link to the first page, or null when this is the first page. */
  startHref: string | null
}) {
  const t = useTranslations('Catalog')
  if (!nextHref && !startHref) return null
  return (
    <nav aria-label={t('pages')} className="mt-10 flex flex-wrap items-center gap-3">
      {startHref ? (
        <Link href={startHref} className={`${buttonVariants({ variant: 'outline' })} no-underline`}>
          {t('backToStart')}
        </Link>
      ) : null}
      {nextHref ? (
        <Link href={nextHref} rel="next" className={`${buttonVariants()} no-underline`}>
          {t('next')}
        </Link>
      ) : null}
    </nav>
  )
}
