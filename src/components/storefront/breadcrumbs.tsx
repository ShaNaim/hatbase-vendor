import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'

export type Crumb = { name: string; href: string | null; lang?: string | undefined }

/** The trail above a page's title. The last crumb is the current page and is not a link. */
export async function Breadcrumbs({ items }: { items: Crumb[] }) {
  const t = await getTranslations('Common')
  return (
    <nav aria-label={t('breadcrumb')} className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-2">
        {items.map((item, i) => {
          const last = i === items.length - 1
          return (
            <li key={`${item.href ?? 'here'}-${i}`} className="flex items-center gap-x-2">
              {last || !item.href ? (
                <span aria-current={last ? 'page' : undefined} lang={item.lang}>
                  {item.name}
                </span>
              ) : (
                <Link
                  href={item.href}
                  lang={item.lang}
                  className="inline-flex min-h-11 items-center underline"
                >
                  {item.name}
                </Link>
              )}
              {last ? null : <span aria-hidden="true">/</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
