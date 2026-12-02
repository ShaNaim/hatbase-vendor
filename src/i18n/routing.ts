import { defineRouting } from 'next-intl/routing'

export const routing = defineRouting({
  locales: ['en', 'bn'],
  defaultLocale: 'en',
  // The locale is always in the URL: /en/..., /bn/...
  localePrefix: 'always',
})

export type Locale = (typeof routing.locales)[number]

export function isLocale(value: string): value is Locale {
  return (routing.locales as readonly string[]).includes(value)
}
