/**
 * Developers, as plain functions and form schemas: API keys, webhook endpoints and the words
 * for their states. Nothing here talks to the API.
 */
import { z } from 'zod'
import { isHttpUrl } from './settings-common'
import { PERMISSIONS, type ApiKey, type Delivery, type Webhook } from './types'

// ---- secrets shown once --------------------------------------------------------------------

/**
 * Splits the one field that holds a secret (`plainKey`, `secret`) from the rest of an answer.
 * The mutation returns only `rest`, so the TanStack Query cache never holds the secret; the
 * caller hands `secret` to the dialog's own state, which is dropped when the dialog closes.
 */
export function splitSecret<T extends Record<string, unknown>, K extends keyof T & string>(
  data: T,
  field: K,
): { secret: string; rest: Omit<T, K> } {
  const { [field]: secret, ...rest } = data
  return { secret: typeof secret === 'string' ? secret : '', rest: rest as Omit<T, K> }
}

// ---- allowed origins -----------------------------------------------------------------------

const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
const ORIGIN = new RegExp(`^https?://(?:\\*\\.)?${LABEL}(?:\\.${LABEL})*(?::\\d{1,5})?$`)
export const MAX_ORIGINS = 20

/**
 * One origin per line (commas work too): `https://shop.example.com`, `http://localhost:3000`
 * or `https://*.example.com` (subdomains only). No path. The API normalises and has the last word.
 */
export function parseOrigins(text: string): { origins: string[]; error?: string } {
  const entries = text
    .split(/[\n,]/)
    .map((e) => e.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  const origins: string[] = []
  for (const e of entries) {
    const lower = e.toLowerCase()
    if (!ORIGIN.test(lower))
      return {
        origins: [],
        error: `"${e.slice(0, 60)}" is not an origin. Use https://shop.example.com, http://localhost:3000 or https://*.example.com, with no path.`,
      }
    if (!origins.includes(lower)) origins.push(lower)
  }
  if (origins.length > MAX_ORIGINS)
    return { origins: [], error: `A key can have at most ${MAX_ORIGINS} origins.` }
  return { origins }
}

// ---- API keys ------------------------------------------------------------------------------

export const keyCreateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a name.')
      .max(100, 'The name can have at most 100 characters.'),
    type: z.enum(['publishable', 'secret']),
    env: z.enum(['test', 'live']),
    scopes: z.array(z.string()),
    origins: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'secret' && v.scopes.length === 0)
      ctx.addIssue({ code: 'custom', path: ['scopes'], message: 'Choose at least one permission.' })
    if (v.type === 'publishable') {
      const { error } = parseOrigins(v.origins)
      if (error) ctx.addIssue({ code: 'custom', path: ['origins'], message: error })
    }
  })
export type KeyCreateValues = z.infer<typeof keyCreateSchema>

export const emptyKey: KeyCreateValues = {
  name: '',
  type: 'publishable',
  env: 'test',
  scopes: [],
  origins: '',
}

/** Scopes belong to secret keys and origins to publishable ones: never send the other. */
export function toKeyCreateBody(v: KeyCreateValues) {
  return {
    type: v.type,
    env: v.env,
    name: v.name.trim(),
    ...(v.type === 'secret'
      ? { scopes: v.scopes }
      : { allowedOrigins: parseOrigins(v.origins).origins }),
  } as const
}

export const keyEditSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a name.')
      .max(100, 'The name can have at most 100 characters.'),
    scopes: z.array(z.string()),
    origins: z.string(),
  })
  .superRefine((v, ctx) => {
    const { error } = parseOrigins(v.origins)
    if (error) ctx.addIssue({ code: 'custom', path: ['origins'], message: error })
  })
export type KeyEditValues = z.infer<typeof keyEditSchema>

export const keyEditValues = (k: ApiKey): KeyEditValues => ({
  name: k.name,
  // A key with no scope list holds every permission, so every box starts ticked.
  scopes: k.scopes ?? [...PERMISSIONS],
  origins: k.allowedOrigins.join('\n'),
})

/** Only what changed, and only the field this kind of key has. `null` when nothing changed. */
export function toKeyPatchBody(key: ApiKey, v: KeyEditValues): Record<string, unknown> | null {
  const body: Record<string, unknown> = {}
  if (v.name.trim() !== key.name) body.name = v.name.trim()
  if (key.type === 'publishable') {
    const next = parseOrigins(v.origins).origins
    if (JSON.stringify(next) !== JSON.stringify(key.allowedOrigins)) body.allowedOrigins = next
  } else if (v.scopes.length > 0) {
    const same = [...v.scopes].sort().join() === [...(key.scopes ?? PERMISSIONS)].sort().join()
    if (!same) body.scopes = v.scopes
  }
  return Object.keys(body).length > 0 ? body : null
}

/** The key this site's storefront runs on: the publishable key in the public env. */
export const isSiteKey = (key: Pick<ApiKey, 'type' | 'key'>, siteKey: string | undefined) =>
  !!siteKey && key.type === 'publishable' && key.key === siteKey

export const KEY_STATUS: Record<
  ApiKey['status'],
  { word: string; tone: 'good' | 'warn' | 'quiet' }
> = {
  active: { word: 'Active', tone: 'good' },
  expiring: { word: 'Expiring', tone: 'warn' },
  revoked: { word: 'Revoked', tone: 'quiet' },
}

export function describeScopes(key: Pick<ApiKey, 'type' | 'scopes' | 'allowedOrigins'>): string {
  if (key.type === 'publishable')
    return key.allowedOrigins.length === 0 ? 'Any origin' : key.allowedOrigins.join(', ')
  return key.scopes === null
    ? 'Every permission'
    : key.scopes.length === 0
      ? 'None'
      : key.scopes.join(', ')
}

// ---- webhooks ------------------------------------------------------------------------------

export const MAX_EVENTS = 10

export const webhookSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, 'Enter the address Haatbase should send events to.')
    .refine(isHttpUrl, 'Enter a web address starting with https://.')
    .refine(
      (v) => !isHttpUrl(v) || new URL(v).protocol === 'https:',
      'The address must start with https://.',
    ),
  description: z.string().trim().max(500, 'The description can have at most 500 characters.'),
  events: z
    .array(z.string())
    .min(1, 'Choose at least one event.')
    .max(MAX_EVENTS, `Choose at most ${MAX_EVENTS} events.`),
  /** Edit only: switching an endpoint on again also clears its failure count. */
  enabled: z.boolean(),
})
export type WebhookValues = z.infer<typeof webhookSchema>

export const emptyWebhook: WebhookValues = { url: '', description: '', events: [], enabled: true }

export const webhookValues = (w: Webhook): WebhookValues => ({
  url: w.url,
  description: w.description ?? '',
  events: [...w.events],
  enabled: w.status === 'enabled',
})

export const toWebhookCreateBody = (v: WebhookValues) => ({
  url: v.url.trim(),
  events: v.events,
  ...(v.description.trim() ? { description: v.description.trim() } : {}),
})

/** Only what changed. An emptied description is sent as `null` to clear it. */
export function toWebhookPatchBody(w: Webhook, v: WebhookValues): Record<string, unknown> | null {
  const body: Record<string, unknown> = {}
  if (v.url.trim() !== w.url) body.url = v.url.trim()
  const description = v.description.trim()
  if (description !== (w.description ?? ''))
    body.description = description === '' ? null : description
  if ([...v.events].sort().join() !== [...w.events].sort().join()) body.events = v.events
  if (v.enabled !== (w.status === 'enabled')) body.status = v.enabled ? 'enabled' : 'disabled'
  return Object.keys(body).length > 0 ? body : null
}

export const WEBHOOK_STATUS: Record<
  Webhook['status'],
  { word: string; tone: 'good' | 'warn' | 'quiet' | 'bad' }
> = {
  enabled: { word: 'On', tone: 'good' },
  disabled: { word: 'Off', tone: 'quiet' },
  auto_disabled: { word: 'Switched off after repeated failures', tone: 'bad' },
}

export const DELIVERY_STATUS: Record<
  Delivery['status'],
  { word: string; tone: 'good' | 'warn' | 'quiet' | 'bad' }
> = {
  pending: { word: 'Waiting', tone: 'warn' },
  succeeded: { word: 'Delivered', tone: 'good' },
  failed: { word: 'Failed, will retry', tone: 'warn' },
  dead: { word: 'Gave up', tone: 'bad' },
}

/** The line to paste into the environment after creating or rotating an endpoint. */
export const webhookEnvLine = (secret: string) => `HAATBASE_WEBHOOK_SECRET=${secret}`

/** The address a deployed copy of this site receives events at. */
export const receiverUrl = (siteUrl: string) =>
  `${siteUrl.replace(/\/+$/, '')}/api/webhooks/haatbase`

/** Local and private addresses the API refuses (a quick hint before it answers `422`). */
export function looksLocal(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === '[::1]' ||
      host === '0.0.0.0'
    )
  } catch {
    return false
  }
}

// ---- date filters --------------------------------------------------------------------------

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The API wants a date-time with an offset; a day filter is a day in the shop's time (+06:00). */
export const dayStart = (day: string) => (DAY.test(day) ? `${day}T00:00:00.000+06:00` : '')
export const dayEnd = (day: string) => (DAY.test(day) ? `${day}T23:59:59.999+06:00` : '')

// ---- messages and audit log ----------------------------------------------------------------

const SUPPRESSION: Record<string, string> = {
  test_mode:
    'Test mode: in test mode only the store staff and verified test recipients receive messages.',
  opted_out: 'The customer has opted out of these messages.',
  disabled: 'This message type is switched off in Notifications settings.',
  quota: 'The plan’s message quota for this period was used up.',
}

/** A suppression reason in plain words; an unknown one is shown as the API wrote it. */
export const suppressionText = (reason: string | null): string =>
  reason ? (SUPPRESSION[reason] ?? reason) : ''

export const MESSAGE_STATUS: Record<
  string,
  { word: string; tone: 'good' | 'warn' | 'quiet' | 'bad' }
> = {
  queued: { word: 'Queued', tone: 'warn' },
  sent: { word: 'Sent', tone: 'good' },
  delivered: { word: 'Delivered', tone: 'good' },
  read: { word: 'Read', tone: 'good' },
  failed: { word: 'Failed', tone: 'bad' },
  suppressed: { word: 'Not sent', tone: 'quiet' },
}

export const ACTOR_TYPES: Record<string, string> = {
  staff: 'Staff member',
  api_key: 'API key',
  customer: 'Customer',
  system: 'System',
  platform_admin: 'Haatbase team',
}
