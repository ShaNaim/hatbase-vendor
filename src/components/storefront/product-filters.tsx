import { useTranslations } from 'next-intl'
import { buttonVariants } from '@/components/ui/button'
import type { ListFilters, Sort } from '@/features/catalog/filters'
import { Link } from '@/i18n/navigation'

type Props = {
  /** The page this form submits to, without locale or query: `/shop`. */
  action: string
  /** The locale-prefixed path the form submits to (a plain GET form needs the real URL). */
  actionUrl: string
  filters: ListFilters
  sorts: readonly Sort[]
  defaultSort: Sort
  /** Pass the flattened category list to show a category select (shop and search only). */
  categories?: { slug: string; name: string; lang: 'en' | undefined }[]
  /** Hidden fields to keep, such as the search text. */
  keep?: Record<string, string>
}

const fieldClass = 'min-h-11 w-full rounded-md border-2 border-border bg-background px-3 text-base'

/**
 * Filters and sort as a plain GET form, so it works without JavaScript and
 * everything ends up in the URL. Changing a filter drops the page cursor.
 */
export function ProductFilters({
  action,
  actionUrl,
  filters,
  sorts,
  defaultSort,
  categories,
  keep,
}: Props) {
  const t = useTranslations('Catalog')
  const active = filters.sort ?? defaultSort
  const open = Boolean(
    filters.category ||
    filters.minTaka !== undefined ||
    filters.maxTaka !== undefined ||
    filters.inStock ||
    filters.sort,
  )
  return (
    <details open={open} className="rounded-lg border-2 border-border bg-surface/40">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 font-semibold">
        {t('filters')}
      </summary>
      <div className="px-4 pb-4 pt-2">
        <form
          method="get"
          action={actionUrl}
          aria-label={t('filters')}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]"
        >
          {Object.entries(keep ?? {}).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <div>
            <label htmlFor="f-sort" className="mb-1 block text-sm font-semibold">
              {t('sortBy')}
            </label>
            <select id="f-sort" name="sort" defaultValue={active} className={fieldClass}>
              {sorts.map((s) => (
                <option key={s} value={s}>
                  {t(`sort.${s as 'newest'}`)}
                </option>
              ))}
            </select>
          </div>
          {categories ? (
            <div>
              <label htmlFor="f-category" className="mb-1 block text-sm font-semibold">
                {t('categoryFilter')}
              </label>
              <select
                id="f-category"
                name="category"
                defaultValue={filters.category ?? ''}
                className={fieldClass}
              >
                <option value="">{t('allCategories')}</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug} lang={c.lang}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <fieldset>
            <legend className="mb-1 block text-sm font-semibold">{t('price')}</legend>
            <div className="flex gap-2">
              <label className="flex-1">
                <span className="sr-only">{t('priceMin')}</span>
                <input
                  name="min"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder={t('priceMin')}
                  defaultValue={filters.minTaka}
                  className={fieldClass}
                />
              </label>
              <label className="flex-1">
                <span className="sr-only">{t('priceMax')}</span>
                <input
                  name="max"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder={t('priceMax')}
                  defaultValue={filters.maxTaka}
                  className={fieldClass}
                />
              </label>
            </div>
          </fieldset>
          <div className="flex items-end">
            <label className="flex min-h-11 items-center gap-2 font-semibold">
              <input
                type="checkbox"
                name="stock"
                value="1"
                defaultChecked={filters.inStock}
                className="size-5 accent-[var(--color-accent)]"
              />
              {t('inStockOnly')}
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
            <button type="submit" className={buttonVariants()}>
              {t('apply')}
            </button>
            <Link
              href={action + (keep?.q ? `?q=${encodeURIComponent(keep.q)}` : '')}
              className={`${buttonVariants({ variant: 'ghost' })} underline`}
            >
              {t('clear')}
            </Link>
          </div>
        </form>
      </div>
    </details>
  )
}
