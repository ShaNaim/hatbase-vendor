import { getLocale, getTranslations } from 'next-intl/server'
import { groupHours, type Day, type Hours } from '@/features/catalog/hours'
import { localiseDigits } from '@/lib/format'
import type { Locale } from '@/i18n/routing'

type Props = {
  hours: Partial<Record<string, Hours>> | null | undefined
  /** Which word to use when a group is closed. */
  closedKey: 'Footer.closed' | 'Contact.closed'
  className?: string
}

/** Opening hours as "Mon to Thu  10:00 - 19:00". Returns nothing when the store set none. */
export async function HoursList({ hours, closedKey, className }: Props) {
  const groups = groupHours(hours)
  if (groups.length === 0) return null
  const [t, locale, closedT] = await Promise.all([
    getTranslations('Days'),
    getLocale() as Promise<Locale>,
    getTranslations(closedKey.split('.')[0] as 'Footer' | 'Contact'),
  ])
  const day = (d: Day) => t(d)
  return (
    <dl className={className}>
      {groups.map((g) => (
        <div key={g.from} className="flex flex-wrap justify-between gap-x-4">
          <dt>
            {g.from === g.to ? day(g.from) : t('range', { from: day(g.from), to: day(g.to) })}
          </dt>
          <dd>
            {g.hours
              ? localiseDigits(`${g.hours.open} – ${g.hours.close}`, locale)
              : closedT('closed')}
          </dd>
        </div>
      ))}
    </dl>
  )
}
