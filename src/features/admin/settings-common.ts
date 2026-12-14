import { z } from 'zod'
import { normalisePhone } from '@/features/checkout/phone'

export const BN = 'bn'

/** A text box that may stay empty, with an upper length. */
export const text = (label: string, max: number) =>
  z.string().trim().max(max, `${label} can have at most ${max} characters.`)

/** An empty box is fine; otherwise a web address the API takes (http or https, at most 2048). */
export const optionalUrl = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === '' || isHttpUrl(v),
      `${label} must be a web address starting with https://.`,
    )

export function isHttpUrl(value: string): boolean {
  if (value.length > 2048) return false
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export const optionalEmail = (label: string) =>
  z
    .string()
    .trim()
    .max(254, `${label} is too long.`)
    .refine(
      (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      `${label} must look like name@example.com.`,
    )

export const optionalPhone = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === '' || normalisePhone(v).ok,
      `${label} must be a phone number, like 01712345678 or +8801712345678.`,
    )

/** "" -> null, so an emptied box clears the stored value. */
export const orNull = (v: string): string | null => (v.trim() === '' ? null : v.trim())

/** "01712345678" -> "+8801712345678"; "" -> null. Only call after the schema has passed. */
export function phoneOrNull(v: string): string | null {
  if (v.trim() === '') return null
  const r = normalisePhone(v)
  return r.ok ? r.e164 : null
}

export type Translations = Record<string, Record<string, string>>

/**
 * The API replaces the whole `translations` object it is sent, so a change to one field must
 * carry every other locale and field along. An empty text removes that field (and an empty
 * locale), because the API stores no empty strings usefully.
 */
export function mergeTranslations(
  current:
    | Readonly<Record<string, Readonly<Record<string, string | null | undefined>>>>
    | null
    | undefined,
  locale: string,
  fields: Readonly<Record<string, string>>,
): Translations {
  const out: Translations = {}
  for (const [loc, entries] of Object.entries(current ?? {})) {
    const kept: Record<string, string> = {}
    for (const [k, v] of Object.entries(entries ?? {})) if (typeof v === 'string') kept[k] = v
    out[loc] = kept
  }
  const target = { ...(out[locale] ?? {}) }
  for (const [k, v] of Object.entries(fields)) {
    if (v.trim() === '') delete target[k]
    else target[k] = v.trim()
  }
  if (Object.keys(target).length > 0) out[locale] = target
  else delete out[locale]
  return out
}

/**
 * The `translations` part of a catalog body. A create leaves it out when there is no Bengali
 * text. An update passes the stored map as `current` and always sends the result, even `{}`:
 * leaving it out would keep the old text after staff emptied the boxes.
 */
export function translationsPatch(
  fields: Readonly<Record<string, string>>,
  multiLanguage: boolean,
  current?: Parameters<typeof mergeTranslations>[0],
): { translations?: Translations } {
  if (!multiLanguage) return {}
  const translations = mergeTranslations(current, BN, fields)
  return current || Object.keys(translations).length > 0 ? { translations } : {}
}

export function sameTranslations(a: Translations, b: Translations): boolean {
  return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b))
}

function sortKeys(t: Translations): Translations {
  return Object.fromEntries(
    Object.keys(t)
      .sort()
      .map((l) => [
        l,
        Object.fromEntries(Object.entries(t[l] ?? {}).sort(([x], [y]) => x.localeCompare(y))),
      ]),
  )
}
