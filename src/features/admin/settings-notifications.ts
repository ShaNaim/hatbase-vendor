import { z } from 'zod'
import type { EmailSettings, EmailTemplate, NotificationSetting } from './types'

export const AUDIENCES = [
  { key: 'customer', label: 'Messages to customers' },
  { key: 'staff', label: 'Alerts to the store team' },
] as const

export const CHANNEL_LABEL = { email: 'Email', whatsapp: 'WhatsApp' } as const

export type SettingEntry = Pick<NotificationSetting, 'eventKey' | 'channel' | 'audience'>

export const settingId = (s: SettingEntry) => `${s.audience}:${s.eventKey}:${s.channel}`

/** Settings of one audience, grouped by event, each with its channels in a fixed order. */
export function groupSettings(
  settings: readonly NotificationSetting[],
  audience: NotificationSetting['audience'],
): { eventKey: string; description: string; entries: NotificationSetting[] }[] {
  const groups = new Map<
    string,
    { eventKey: string; description: string; entries: NotificationSetting[] }
  >()
  for (const s of settings) {
    if (s.audience !== audience) continue
    const g = groups.get(s.eventKey) ?? {
      eventKey: s.eventKey,
      description: s.description,
      entries: [],
    }
    g.entries.push(s)
    groups.set(s.eventKey, g)
  }
  for (const g of groups.values())
    g.entries.sort((a, b) => (a.channel === b.channel ? 0 : a.channel === 'email' ? -1 : 1))
  return [...groups.values()]
}

/** The one entry a toggle changes. The API leaves every other entry alone. */
export const toggleBody = (s: SettingEntry, enabled: boolean) => ({
  settings: [{ eventKey: s.eventKey, channel: s.channel, audience: s.audience, enabled }],
})

export const senderSchema = z.object({
  fromName: z
    .string()
    .trim()
    .max(80, 'The name can have at most 80 characters.')
    .regex(/^[^\r\n<>"]*$/, 'No line breaks, quotes or angle brackets.'),
  replyTo: z
    .string()
    .trim()
    .max(254, 'That address is too long.')
    .refine(
      (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      'Enter an email address like help@example.com.',
    ),
})
export type SenderValues = z.infer<typeof senderSchema>

export const senderValues = (e: EmailSettings): SenderValues => ({
  fromName: e.fromName ?? '',
  replyTo: e.replyTo ?? '',
})

export const toSenderBody = (v: SenderValues) => ({
  fromName: v.fromName.trim() === '' ? null : v.fromName.trim(),
  replyTo: v.replyTo.trim() === '' ? null : v.replyTo.trim(),
})

export const templateSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1, 'Enter a subject.')
    .max(300, 'The subject can have at most 300 characters.'),
  html: z.string().trim().min(1, 'Enter the email body.').max(100_000, 'The body is too long.'),
  text: z
    .string()
    .trim()
    .min(1, 'Enter the plain-text version.')
    .max(50_000, 'The text is too long.'),
})
export type TemplateValues = z.infer<typeof templateSchema>

export const templateValues = (t: EmailTemplate): TemplateValues => ({
  subject: t.subject,
  html: t.html,
  text: t.text,
})

/** Template variables written as the email language wants them: `{{name}}`. */
export const variableTag = (name: string) => `{{${name}}}`

export type TemplateGroup = {
  eventKey: string
  label: string
  en?: EmailTemplate
  bn?: EmailTemplate
}

/** One row per event with its English and Bengali template; staff alerts are named by their audience. */
export function groupTemplates(
  templates: readonly EmailTemplate[],
  settings: readonly NotificationSetting[],
): TemplateGroup[] {
  const label = new Map<string, string>()
  for (const s of settings) {
    const key = s.audience === 'staff' ? `staff.${s.eventKey}` : s.eventKey
    if (s.channel === 'email' && !label.has(key)) label.set(key, s.description)
  }
  const groups = new Map<string, TemplateGroup>()
  for (const t of templates) {
    const g = groups.get(t.eventKey) ?? {
      eventKey: t.eventKey,
      label: label.get(t.eventKey) ?? t.eventKey,
    }
    g[t.locale] = t
    groups.set(t.eventKey, g)
  }
  return [...groups.values()]
}

export const LOCALE_NAME = { en: 'English', bn: 'Bengali' } as const
