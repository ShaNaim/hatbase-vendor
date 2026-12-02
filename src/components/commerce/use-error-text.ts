'use client'

import { useCallback } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { describeError, type ErrorView } from '@/features/cart/errors'
import { formatBdt, formatInteger } from '@/lib/format'
import type { Locale } from '@/i18n/routing'

/** Words for a failure, in the page's language. Money values (`...Paisa`) are formatted here. */
export function useErrorText() {
  const t = useTranslations('Errors')
  const locale = useLocale() as Locale
  const text = useCallback(
    (view: ErrorView): string => {
      const values: Record<string, string | number> = {}
      for (const [k, v] of Object.entries(view.values ?? {})) {
        if (k.endsWith('Paisa') && typeof v === 'number') values[k] = formatBdt(v, locale)
        else values[k] = v
      }
      return t(view.key as never, values as never)
    },
    [t, locale],
  )
  const of = useCallback((error: unknown) => text(describeError(error)), [text])
  return { text, of, formatInteger: (n: number) => formatInteger(n, locale) }
}
