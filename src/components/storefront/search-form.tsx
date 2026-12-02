import { Search } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { cn } from '@/lib/utils'

/** A plain GET form: it works without JavaScript. */
export async function SearchForm({
  className,
  id,
  defaultValue,
}: {
  className?: string
  id: string
  defaultValue?: string
}) {
  const [t, locale] = await Promise.all([getTranslations('Nav'), getLocale()])
  return (
    <form role="search" action={`/${locale}/search`} method="get" className={cn('flex', className)}>
      <label htmlFor={id} className="sr-only">
        {t('searchLabel')}
      </label>
      <input
        id={id}
        name="q"
        type="search"
        required
        defaultValue={defaultValue}
        maxLength={100}
        placeholder={t('searchPlaceholder')}
        className="min-h-11 min-w-0 flex-1 rounded-s-md border-2 border-r-0 border-border bg-background px-3 text-base placeholder:text-muted-foreground"
      />
      <button
        type="submit"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-e-md bg-accent px-3 text-accent-foreground hover:bg-accent/90"
      >
        <Search className="size-5" aria-hidden />
        <span className="sr-only">{t('searchButton')}</span>
      </button>
    </form>
  )
}
