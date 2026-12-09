import { z } from 'zod'
import {
  BN,
  mergeTranslations,
  optionalEmail,
  optionalPhone,
  optionalUrl,
  orNull,
  phoneOrNull,
  sameTranslations,
  text,
  type Translations,
} from './settings-common'
import type { StorePatch, StoreSettings } from './types'

export const DAYS = [
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
  ['sun', 'Sunday'],
] as const
export type Day = (typeof DAYS)[number][0]

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const hour = z.object({ closed: z.boolean(), open: z.string().trim(), close: z.string().trim() })

export const storeSchema = z
  .object({
    tagline: text('The tagline', 160),
    description: text('The description', 5000),
    email: optionalEmail('The email'),
    phone: optionalPhone('The phone'),
    whatsapp: optionalPhone('The WhatsApp number'),
    address: text('The address', 500),
    mapsUrl: optionalUrl('The map link'),
    facebook: optionalUrl('The Facebook link'),
    instagram: optionalUrl('The Instagram link'),
    tiktok: optionalUrl('The TikTok link'),
    youtube: optionalUrl('The YouTube link'),
    x: optionalUrl('The X link'),
    seoTitle: text('The search title', 70),
    seoDescription: text('The search description', 320),
    announcementEnabled: z.boolean(),
    announcementText: text('The announcement', 200),
    announcementUrl: optionalUrl('The announcement link'),
    hours: z.object({
      mon: hour,
      tue: hour,
      wed: hour,
      thu: hour,
      fri: hour,
      sat: hour,
      sun: hour,
    }),
    // Bengali, for plans with `multi_language.enabled`
    bnTagline: text('The Bengali tagline', 160),
    bnDescription: text('The Bengali description', 5000),
    bnAnnouncement: text('The Bengali announcement', 200),
  })
  .superRefine((v, ctx) => {
    if (v.announcementEnabled && v.announcementText === '')
      ctx.addIssue({
        code: 'custom',
        path: ['announcementText'],
        message: 'Write the announcement, or switch the bar off.',
      })
    for (const [day] of DAYS) {
      const h = v.hours[day]
      if (h.closed) continue
      if (!HHMM.test(h.open))
        ctx.addIssue({
          code: 'custom',
          path: ['hours', day, 'open'],
          message: 'Use 24-hour time, like 09:00.',
        })
      if (!HHMM.test(h.close))
        ctx.addIssue({
          code: 'custom',
          path: ['hours', day, 'close'],
          message: 'Use 24-hour time, like 18:00.',
        })
    }
  })
export type StoreFormValues = z.infer<typeof storeSchema>

const tr = (s: StoreSettings, key: string) => s.translations?.[BN]?.[key] ?? ''

export function storeFormValues(s: StoreSettings): StoreFormValues {
  const hours = Object.fromEntries(
    DAYS.map(([d]) => {
      const h = s.businessHours?.[d]
      return [d, { closed: !h, open: h?.open ?? '09:00', close: h?.close ?? '18:00' }]
    }),
  ) as StoreFormValues['hours']
  const bar = 'enabled' in s.announcementBar ? s.announcementBar : null
  const social = 'facebook' in s.social ? s.social : null
  const seo = 'title' in s.seo ? s.seo : null
  return {
    tagline: s.tagline ?? '',
    description: s.description ?? '',
    email: s.contact.email ?? '',
    phone: s.contact.phone ?? '',
    whatsapp: s.contact.whatsapp ?? '',
    address: s.contact.address ?? '',
    mapsUrl: s.contact.mapsUrl ?? '',
    facebook: social?.facebook ?? '',
    instagram: social?.instagram ?? '',
    tiktok: social?.tiktok ?? '',
    youtube: social?.youtube ?? '',
    x: social?.x ?? '',
    seoTitle: seo?.title ?? '',
    seoDescription: seo?.description ?? '',
    announcementEnabled: bar?.enabled ?? false,
    announcementText: bar?.text ?? '',
    announcementUrl: bar?.url ?? '',
    hours,
    bnTagline: tr(s, 'tagline'),
    bnDescription: tr(s, 'description'),
    bnAnnouncement: tr(s, 'announcement'),
  }
}

/**
 * The PATCH body. Every object section replaces the stored one, so each is sent whole. Name,
 * languages, timezone, theme, tax, checkout and maintenance are not touched here. Translations
 * are sent only when Bengali is on and something changed, merged into the stored ones (the
 * policies' translations live in the same object).
 */
export function toStorePatch(
  v: StoreFormValues,
  current: StoreSettings,
  options: { translate: boolean },
): StorePatch {
  const patch: StorePatch = {
    tagline: orNull(v.tagline),
    description: orNull(v.description),
    contact: {
      email: orNull(v.email),
      phone: phoneOrNull(v.phone),
      whatsapp: phoneOrNull(v.whatsapp),
      address: orNull(v.address),
      mapsUrl: orNull(v.mapsUrl),
    },
    social: {
      facebook: orNull(v.facebook),
      instagram: orNull(v.instagram),
      tiktok: orNull(v.tiktok),
      youtube: orNull(v.youtube),
      x: orNull(v.x),
    },
    seo: { title: orNull(v.seoTitle), description: orNull(v.seoDescription) },
    announcementBar: {
      enabled: v.announcementEnabled,
      text: orNull(v.announcementText),
      url: orNull(v.announcementUrl),
    },
    businessHours: Object.fromEntries(
      DAYS.map(([d]) => {
        const h = v.hours[d]
        return [d, h.closed ? null : { open: h.open, close: h.close }]
      }),
    ),
  }
  if (options.translate) {
    const next: Translations = mergeTranslations(current.translations, BN, {
      tagline: v.bnTagline,
      description: v.bnDescription,
      announcement: v.bnAnnouncement,
    })
    if (!sameTranslations(next, mergeTranslations(current.translations, BN, {})))
      patch.translations = next
  }
  return patch
}

/** The settings this page shows but does not change, as label and text pairs. */
export function readOnlyFacts(s: StoreSettings): { label: string; value: string }[] {
  const theme = 'primaryColor' in s.theme ? s.theme : null
  const tax = 'rateBps' in s.tax ? s.tax : null
  return [
    { label: 'Store name', value: s.name },
    { label: 'Address of the store', value: s.slug },
    { label: 'Currency', value: s.currency },
    { label: 'Time zone', value: s.timezone },
    { label: 'Languages', value: s.supportedLocales.join(', ') },
    { label: 'Main language', value: s.defaultLocale },
    {
      label: 'Cash on delivery',
      value: !s.checkout.codEnabled
        ? 'Off'
        : s.checkout.codConfirmation === 'whatsapp_otp'
          ? 'On, confirmed by a WhatsApp code'
          : 'On',
    },
    { label: 'Cart is held for', value: `${s.checkout.reservationExpiryMinutes} minutes` },
    {
      label: 'Tax',
      value: tax
        ? `${(tax.rateBps / 100).toFixed(2).replace(/\.?0+$/, '')}% (${tax.inclusive ? 'included in prices' : 'added at checkout'})`
        : 'Not set',
    },
    {
      label: 'Colours',
      value: theme
        ? [theme.primaryColor, theme.accentColor].filter(Boolean).join(', ') || 'Default'
        : 'Default',
    },
    { label: 'Maintenance mode', value: s.maintenanceMode ? 'On' : 'Off' },
  ]
}
