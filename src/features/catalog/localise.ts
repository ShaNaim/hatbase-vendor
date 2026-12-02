import type { Locale } from '@/i18n/routing'

type Translations =
  { [locale: string]: { [key: string]: string | null | undefined } | undefined } | null | undefined

/** A piece of text and the language to declare on it when it is not the page's. */
export type LocalText = { text: string; lang: 'en' | undefined }

/**
 * The text for `key` in `locale`, from the API's `translations`; the base text
 * when there is no translation. The store's own language is English, so
 * base text shown on a Bengali page carries `lang="en"` for screen readers.
 */
export function localise(
  translations: Translations,
  locale: Locale,
  key: string,
  base: string | null | undefined,
): LocalText | null {
  if (locale !== 'en') {
    const translated = translations?.[locale]?.[key]
    if (typeof translated === 'string' && translated.trim() !== '') {
      return { text: translated, lang: undefined }
    }
  }
  if (typeof base !== 'string' || base.trim() === '') return null
  return { text: base, lang: locale === 'en' ? undefined : 'en' }
}

/** Like `localise`, for text that must exist (a title): falls back to an empty string. */
export function localiseOr(
  translations: Translations,
  locale: Locale,
  key: string,
  base: string | null | undefined,
): LocalText {
  return localise(translations, locale, key, base) ?? { text: '', lang: undefined }
}
