/**
 * The decisions the seed script makes, as plain functions so they can be
 * tested without an API: how to retry, how to read a plan-limit error, which
 * store sections to fill, what a half-finished product still needs.
 */
import { HaatbaseError } from '../../src/lib/haatbase/errors'

// ------------------------------------------------------------------ errors

export type ErrorKind =
  | 'plan_limit' // 402 PLAN_LIMIT_REACHED
  | 'feature_not_in_plan' // 403 FEATURE_NOT_IN_PLAN
  | 'rate_limited' // 429
  | 'transient' // network, 5xx
  | 'conflict' // 409: it exists already
  | 'other'

export function classifyError(error: unknown): ErrorKind {
  if (!(error instanceof HaatbaseError)) return 'other'
  if (error.status === 402 && error.code === 'PLAN_LIMIT_REACHED') return 'plan_limit'
  if (error.status === 403 && error.code === 'FEATURE_NOT_IN_PLAN') return 'feature_not_in_plan'
  if (error.status === 429) return 'rate_limited'
  if (error.status === 0 || error.status >= 500) return 'transient'
  if (error.status === 409) return 'conflict'
  return 'other'
}

export type PlanLimit = { key?: string; limit?: number; usage?: number }

/** `402 PLAN_LIMIT_REACHED` carries `{ key, limit, usage }` in its details. */
export function planLimitOf(error: HaatbaseError): PlanLimit {
  const d = error.details
  if (typeof d !== 'object' || d === null) return {}
  const r = d as Record<string, unknown>
  return {
    key: typeof r.key === 'string' ? r.key : undefined,
    limit: typeof r.limit === 'number' ? r.limit : undefined,
    usage: typeof r.usage === 'number' ? r.usage : undefined,
  }
}

export function describePlanLimit(what: string, error: HaatbaseError): string {
  const { key, limit, usage } = planLimitOf(error)
  const detail = key
    ? ` (${key}${limit !== undefined ? `: limit ${limit}` : ''}${usage !== undefined ? `, in use ${usage}` : ''})`
    : ''
  return `Your plan's limit was reached while creating ${what}${detail}. Upgrade the plan in the console to add more; the rest of the seed continues.`
}

export const NO_TRANSLATIONS_NOTE =
  'The plan has no multi-language feature (403 FEATURE_NOT_IN_PLAN), so Bengali titles and descriptions were left out. They need the Growth plan or higher. Running the seed again after an upgrade adds them to what it still has to create, not to what already exists.'

// ------------------------------------------------------------------- retry

export type RetryOptions = {
  sleep: (ms: number) => Promise<void>
  /** Called before waiting, so the script can say what it is doing. */
  onWait?: (message: string) => void
  maxRateLimitRetries?: number
  maxTransientRetries?: number
  /** Longest single wait for a 429, in seconds. */
  maxWaitSeconds?: number
}

/** Retries 429 (waiting Retry-After) and transient failures. Everything else is thrown as it is. */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions): Promise<T> {
  const maxRate = opts.maxRateLimitRetries ?? 6
  const maxTransient = opts.maxTransientRetries ?? 2
  const cap = opts.maxWaitSeconds ?? 120
  let rate = 0
  let transient = 0
  for (;;) {
    try {
      return await fn()
    } catch (error) {
      const kind = classifyError(error)
      if (kind === 'rate_limited' && rate < maxRate) {
        const seconds = Math.min(cap, Math.max(1, (error as HaatbaseError).retryAfter ?? 5))
        rate++
        opts.onWait?.(
          `Rate limited (429). Waiting ${seconds}s, then retrying (${rate}/${maxRate}).`,
        )
        await opts.sleep(seconds * 1000)
      } else if (kind === 'transient' && transient < maxTransient) {
        transient++
        opts.onWait?.(
          `Temporary failure. Retrying in ${transient}s (${transient}/${maxTransient}).`,
        )
        await opts.sleep(transient * 1000)
      } else throw error
    }
  }
}

/** Wraps every method of an object in `withRetry`. */
export function retrying<A extends object>(api: A, opts: RetryOptions): A {
  return new Proxy(api, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown
      if (typeof value !== 'function') return value
      return (...args: unknown[]) =>
        withRetry(() => (value as (...a: unknown[]) => Promise<unknown>).apply(target, args), opts)
    },
  })
}

// ---------------------------------------------------------- request bodies

/** Removes the `translations` field (and Bengali-only locales) from a request body. */
export function stripTranslations<T extends Record<string, unknown>>(
  body: T,
): Omit<T, 'translations'> {
  const copy = { ...body }
  delete copy.translations
  return copy
}

export const toHtml = (text: string) =>
  `<p>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`

// ------------------------------------------------------------ store merge

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }
type Obj = { [k: string]: Json }

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** True when a value holds nothing the vendor set: null, '', false, 0, or an object of such. */
export function isBlank(value: unknown): boolean {
  if (value === null || value === undefined || value === '' || value === false || value === 0)
    return true
  if (Array.isArray(value)) return value.length === 0
  if (isObj(value)) return Object.values(value).every(isBlank)
  return false
}

/** Sections whose API defaults are not blank, and the default that still counts as unset. */
function isUnsetSection(key: string, current: unknown): boolean {
  if (key === 'checkout' && isObj(current)) return current.codConfirmation === 'off'
  return isBlank(current)
}

/**
 * Settings sections are REPLACED by `PATCH /v1/admin/store` (feedback 12), so
 * a section is sent whole. Rules:
 *  - a blank section is replaced by ours;
 *  - a section the vendor already filled keeps its values; only blank fields are filled;
 *  - with `force`, ours wins.
 * Returns the merged section, or null when nothing would change.
 */
export function mergeSection(
  key: string,
  current: unknown,
  desired: Json,
  force: boolean,
): Json | null {
  let next: Json
  if (force || isUnsetSection(key, current)) next = desired
  else if (isObj(current) && isObj(desired)) {
    next = { ...current }
    for (const [k, v] of Object.entries(desired)) {
      const have = (current as Obj)[k]
      // Per-locale maps (translations) and per-day maps (businessHours) merge one level deeper.
      if (isObj(have) && isObj(v) && (key === 'translations' || key === 'businessHours')) {
        next[k] = { ...v, ...have }
      } else if (isBlank(have) && !isBlank(v)) next[k] = v
    }
  } else return null
  return stable(next) === stable(current) ? null : next
}

/** JSON with sorted keys, so two objects with the same content compare equal. */
export function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (isObj(value))
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`
  return JSON.stringify(value) ?? 'null'
}

export type StorePatchInput = {
  current: Record<string, unknown>
  desired: Record<string, Json>
  force: boolean
}

const SCALARS = new Set([
  'tagline',
  'description',
  'logoMediaId',
  'faviconMediaId',
  'bannerMediaId',
  'ogMediaId',
])

/** The PATCH body for `/v1/admin/store`, and which keys it fills. Empty body means nothing to do. */
export function buildStorePatch({ current, desired, force }: StorePatchInput): {
  patch: Record<string, Json>
  filled: string[]
} {
  const patch: Record<string, Json> = {}
  for (const [key, want] of Object.entries(desired)) {
    if (SCALARS.has(key)) {
      if (want !== null && (force || isBlank(current[key]))) {
        if (current[key] !== want) patch[key] = want
      }
    } else if (key === 'supportedLocales') {
      const have = Array.isArray(current[key]) ? (current[key] as string[]) : []
      if (force || have.length <= 1) {
        if (JSON.stringify(have) !== JSON.stringify(want)) patch[key] = want
      }
    } else {
      const merged = mergeSection(key, current[key], want, force)
      if (merged !== null) patch[key] = merged
    }
  }
  return { patch, filled: Object.keys(patch) }
}

// ----------------------------------------------------------- product plan

export type VariantView = {
  id: string
  sku: string | null
  optionValues: { optionName: string; value: string }[]
}
export type ProductView = {
  id: string
  options: { name: string }[]
  variants: VariantView[]
  media: unknown[]
}

export type ProductWork = {
  /** Option definitions still to be set. */
  setOptions: boolean
  /** Variants with no SKU yet: the seed always gives variants a SKU, so none means not configured. */
  variantsToConfigure: VariantView[]
  /** The product has no pictures yet. */
  needsMedia: boolean
}

/** What an existing product still lacks. Nothing for a finished one, so a re-run changes nothing. */
export function planProductWork(
  existing: ProductView,
  wants: { options: boolean; images: boolean },
): ProductWork {
  const hasOptions = existing.options.length > 0
  return {
    setOptions: wants.options && !hasOptions,
    variantsToConfigure: wants.options && hasOptions ? existing.variants.filter((v) => !v.sku) : [],
    needsMedia: wants.images && existing.media.length === 0,
  }
}

/** Finds the variant with exactly these option values (in option order). */
export function findVariant(
  variants: VariantView[],
  optionNames: string[],
  values: string[],
): VariantView | undefined {
  return variants.find((v) =>
    optionNames.every(
      (name, i) => v.optionValues.find((o) => o.optionName === name)?.value === values[i],
    ),
  )
}

export function cartesian(options: { name: string; values: string[] }[]): string[][] {
  return options.reduce<string[][]>(
    (acc, o) => acc.flatMap((a) => o.values.map((v) => [...a, v])),
    [[]],
  )
}

const abbreviate = (v: string) =>
  v
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase()

/** A unique, readable SKU for a variant: `MM-POT-SMA`, `MM-MUG-TER`. */
export function variantSku(base: string, values: string[]): string {
  return [base, ...values.map(abbreviate)].join('-')
}

// ---------------------------------------------------------------- summary

export type Tally = { created: number; skipped: number; failed: number; limited: number }
export class Summary {
  readonly sections = new Map<string, Tally>()
  readonly notes: string[] = []
  readonly failures: string[] = []

  private tally(section: string): Tally {
    let t = this.sections.get(section)
    if (!t) this.sections.set(section, (t = { created: 0, skipped: 0, failed: 0, limited: 0 }))
    return t
  }
  created(section: string, n = 1) {
    this.tally(section).created += n
  }
  skipped(section: string, n = 1) {
    this.tally(section).skipped += n
  }
  limited(section: string, n = 1) {
    this.tally(section).limited += n
  }
  failed(section: string, what: string, reason: string) {
    this.tally(section).failed += 1
    this.failures.push(`${section}: ${what}: ${reason}`)
  }
  note(message: string) {
    if (!this.notes.includes(message)) this.notes.push(message)
  }
  get hasFailures() {
    return this.failures.length > 0
  }
  /** True when nothing was created anywhere (what a second run should show). */
  get createdNothing() {
    return [...this.sections.values()].every((t) => t.created === 0)
  }
  format(): string {
    const lines = ['', 'Summary', '-------']
    for (const [section, t] of this.sections)
      lines.push(
        `${section.padEnd(14)} created ${t.created}, skipped ${t.skipped}, failed ${t.failed}${t.limited ? `, stopped by plan limit ${t.limited}` : ''}`,
      )
    if (this.notes.length) lines.push('', 'Notes', ...this.notes.map((n) => `  - ${n}`))
    if (this.failures.length) lines.push('', 'Failures', ...this.failures.map((f) => `  - ${f}`))
    return lines.join('\n')
  }
}
