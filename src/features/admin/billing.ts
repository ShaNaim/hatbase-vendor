/**
 * Billing, as plain functions: how a meter reads, how a plan is worded, and what each billing
 * action tells the staff member before it is sent. The confirmations only DESCRIBE a request;
 * nothing here calls the API, so a dialog cannot send by itself.
 */
import { formatBdt, formatDate } from '@/lib/format'
import type {
  AddonOffer,
  AddonPurchase,
  BillingPlan,
  PlanEntitlement,
  PlanPrice,
  Subscription,
  UsageRow,
} from './types'

const money = (paisa: number) => formatBdt(paisa, 'en')
const day = (iso: string) => formatDate(iso, 'en')

// ---- usage meters --------------------------------------------------------------------------

export type MeterState = 'untracked' | 'unlimited' | 'ok' | 'near' | 'full' | 'over'

export type Meter = {
  key: string
  name: string
  state: MeterState
  /** 0 to 1, for the bar. */
  ratio: number
  /** "12 of 50 products", in words and numbers: never colour alone. */
  text: string
  /** "Near the limit", "Over the limit by 3": empty when all is well. */
  status: string
}

/** A meter turns "near" at this share of the limit. */
export const NEAR_LIMIT = 0.8

export function unitLabel(unit: string | null): string {
  if (!unit || unit === 'count') return ''
  return unit === 'gb' ? ' GB' : ` ${unit}`
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function usageMeter(row: UsageRow): Meter {
  const unit = unitLabel(row.unit)
  const base = { key: row.key, name: row.name }
  if (!row.tracked || row.used === null)
    return { ...base, state: 'untracked', ratio: 0, text: 'Not counted yet', status: '' }
  const used = round2(row.used)
  if (row.limit < 0)
    return {
      ...base,
      state: 'unlimited',
      ratio: 0,
      text: `${used}${unit} used, no limit`,
      status: '',
    }
  const text = `${used} of ${row.limit}${unit}`
  if (row.limit === 0)
    return {
      ...base,
      state: used > 0 ? 'over' : 'ok',
      ratio: used > 0 ? 1 : 0,
      text: `${used} of 0${unit}`,
      status: used > 0 ? `Over the limit by ${used}` : 'Not part of your plan',
    }
  const ratio = Math.min(1, used / row.limit)
  if (used > row.limit)
    return {
      ...base,
      state: 'over',
      ratio: 1,
      text,
      status: `Over the limit by ${round2(used - row.limit)}${unit}`,
    }
  if (used === row.limit) return { ...base, state: 'full', ratio: 1, text, status: 'At the limit' }
  if (used / row.limit >= NEAR_LIMIT)
    return { ...base, state: 'near', ratio, text, status: 'Near the limit' }
  return { ...base, state: 'ok', ratio, text, status: '' }
}

/** Every limit and metered row, worst first so a problem is never below the fold. */
export function usageMeters(rows: readonly UsageRow[]): Meter[] {
  const weight: Record<MeterState, number> = {
    over: 0,
    full: 1,
    near: 2,
    ok: 3,
    unlimited: 4,
    untracked: 5,
  }
  return rows
    .map(usageMeter)
    .map((m, i) => ({ m, i }))
    .sort((a, b) => weight[a.m.state] - weight[b.m.state] || a.i - b.i)
    .map(({ m }) => m)
}

// ---- plan features in plain words ----------------------------------------------------------

export const CATEGORY_LABELS: Record<string, string> = {
  catalog_media: 'Catalogue and pictures',
  team: 'Team',
  orders_sales: 'Orders and sales',
  messaging: 'Messages',
  store_features: 'Store features',
  developer: 'Developers',
  insights_support: 'Reports and support',
}

type ValueLike = { type: string; unit: string | null; value: number | boolean | string }

export function entitlementText(e: ValueLike): string {
  if (e.type === 'feature') return e.value === true ? 'Included' : 'Not included'
  if (typeof e.value === 'number') {
    if (e.value < 0) return 'No limit'
    if (e.value === 0 && e.type === 'limit') return 'Not included'
    return `Up to ${e.value}${unitLabel(e.unit)}`
  }
  return String(e.value)
}

export function groupEntitlements<T extends { category: string }>(items: readonly T[]) {
  const groups: { category: string; label: string; items: T[] }[] = []
  for (const item of items) {
    let group = groups.find((g) => g.category === item.category)
    if (!group) {
      group = {
        category: item.category,
        label: CATEGORY_LABELS[item.category] ?? 'Other',
        items: [],
      }
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
}

// ---- comparing plans -----------------------------------------------------------------------

export type PlanDifference = {
  key: string
  name: string
  from: string
  to: string
  /** `lose`: something the store has now goes away; `gain`: something new; the rest are amounts. */
  kind: 'gain' | 'lose' | 'more' | 'less' | 'changed'
}

/** A limit as a number where -1 (no limit) is the largest. */
const rank = (v: number | boolean | string): number | null =>
  typeof v === 'number' ? (v < 0 ? Number.POSITIVE_INFINITY : v) : null

/** What changes for the store when it moves from `from` to `to`; equal features are left out. */
export function comparePlans(
  from: readonly PlanEntitlement[],
  to: readonly PlanEntitlement[],
): PlanDifference[] {
  const before = new Map(from.map((e) => [e.key, e]))
  const out: PlanDifference[] = []
  for (const next of to) {
    const prev = before.get(next.key)
    if (!prev || prev.value === next.value) continue
    const a = rank(prev.value)
    const b = rank(next.value)
    let kind: PlanDifference['kind'] = 'changed'
    if (next.type === 'feature') kind = next.value === true ? 'gain' : 'lose'
    else if (a !== null && b !== null) kind = b > a ? 'more' : 'less'
    out.push({
      key: next.key,
      name: next.name,
      from: entitlementText(prev),
      to: entitlementText(next),
      kind,
    })
  }
  return out
}

/** The differences that take something away from the store. */
export const losses = (diff: readonly PlanDifference[]) =>
  diff.filter((d) => d.kind === 'lose' || d.kind === 'less')

export function priceFor(plan: Pick<BillingPlan, 'prices'>, interval: PlanPrice['interval']) {
  return plan.prices.find((p) => p.interval === interval)
}

/** A yearly price compared by its monthly share, the way the API decides upgrade or downgrade. */
export const monthlyEquivalent = (price: Pick<PlanPrice, 'amount' | 'interval'>) =>
  price.interval === 'year' ? price.amount / 12 : price.amount

export const intervalWord = (i: PlanPrice['interval']) => (i === 'year' ? 'year' : 'month')

export function priceText(price: Pick<PlanPrice, 'amount' | 'interval'>): string {
  return price.amount === 0 ? 'Free' : `${money(price.amount)} a ${intervalWord(price.interval)}`
}

export type ChangeKind = 'same' | 'swap' | 'upgrade' | 'downgrade'

/**
 * How the API will treat a plan change (see its description): from a trial the plan is swapped;
 * a more expensive plan (by monthly price) starts now with an invoice for the full price; a
 * cheaper or equal one waits for the renewal.
 */
export function changeKind(
  sub: Pick<Subscription, 'status' | 'plan' | 'price'>,
  target: { slug: string },
  targetPrice: Pick<PlanPrice, 'amount' | 'interval'>,
): ChangeKind {
  if (sub.plan.slug === target.slug && sub.price.interval === targetPrice.interval) return 'same'
  if (sub.status === 'trialing') return 'swap'
  return monthlyEquivalent(targetPrice) > monthlyEquivalent(sub.price) ? 'upgrade' : 'downgrade'
}

// ---- the subscription in words -------------------------------------------------------------

export type SubscriptionNote = { tone: 'warn' | 'bad' | 'quiet'; text: string }

const STATUS_WORDS: Record<Subscription['status'], string> = {
  trialing: 'On trial',
  active: 'Active',
  past_due: 'Payment due',
  cancelled: 'Cancelled',
  expired: 'Expired',
  incomplete: 'Not finished',
}
export const statusWord = (s: Subscription['status']) => STATUS_WORDS[s]

export function subscriptionNotes(
  sub: Subscription | null,
  billingState: 'ok' | 'over_limit' | 'read_only',
): SubscriptionNote[] {
  const notes: SubscriptionNote[] = []
  if (!sub) {
    notes.push({ tone: 'warn', text: 'The store has no current subscription.' })
  } else {
    if (sub.status === 'past_due')
      notes.push({
        tone: 'bad',
        text: 'A payment is overdue. Pay the open invoice to keep the store fully active.',
      })
    if (sub.status === 'trialing' && sub.trialEndsAt)
      notes.push({ tone: 'quiet', text: `The trial ends on ${day(sub.trialEndsAt)}.` })
    if (sub.cancelAtPeriodEnd)
      notes.push({
        tone: 'warn',
        text: `The subscription is set to end on ${day(sub.currentPeriodEnd)}. You can resume it until then.`,
      })
    if (sub.scheduledChange)
      notes.push({
        tone: 'quiet',
        text: `On ${day(sub.scheduledChange.effectiveAt)} the plan changes to ${sub.scheduledChange.plan.name} (${priceText(sub.scheduledChange.price)}).`,
      })
  }
  if (billingState === 'read_only')
    notes.push({
      tone: 'bad',
      text: 'The store is read-only. Subscribe again to make changes.',
    })
  else if (billingState === 'over_limit')
    notes.push({
      tone: 'warn',
      text: 'Something is used beyond your plan, so creating more of it is blocked.',
    })
  return notes
}

/** "Renews on 3 Jan 2027" / "Ends on …" / "Trial ends …": the one line under the plan name. */
export function periodLine(sub: Subscription): string {
  if (sub.status === 'cancelled' || sub.status === 'expired')
    return `Ended on ${day(sub.endedAt ?? sub.currentPeriodEnd)}`
  if (sub.cancelAtPeriodEnd) return `Ends on ${day(sub.currentPeriodEnd)}`
  return `${day(sub.currentPeriodStart)} to ${day(sub.currentPeriodEnd)}, renews on ${day(sub.currentPeriodEnd)}`
}

// ---- confirmations -------------------------------------------------------------------------

export type Confirmation = {
  title: string
  /** What will happen, one sentence each: money, dates, features lost. */
  lines: string[]
  confirmLabel: string
  /** The status line after it worked. */
  done: string
  /** The call the confirm button sends. Describing it sends nothing. */
  request: { method: 'POST' | 'DELETE'; path: string; body?: unknown }
}

export function changePlanConfirmation(args: {
  subscription: Subscription
  currentPlan: BillingPlan | undefined
  target: BillingPlan
  interval: PlanPrice['interval']
}): Confirmation | null {
  const { subscription: sub, currentPlan, target, interval } = args
  const price = priceFor(target, interval)
  if (!price) return null
  const kind = changeKind(sub, target, price)
  if (kind === 'same') return null
  const lines: string[] = []
  if (kind === 'swap')
    lines.push(
      `The plan changes to ${target.name} now. Your trial stays as it is${sub.trialEndsAt ? ` and ends on ${day(sub.trialEndsAt)}` : ''}.`,
    )
  else if (kind === 'upgrade')
    lines.push(
      `The plan changes to ${target.name} today and a new billing period starts now.`,
      `An invoice for the full price, ${priceText(price)}, is opened. Nothing is taken off for the time left on the current period.`,
    )
  else
    lines.push(
      `The plan changes to ${target.name} on ${day(sub.currentPeriodEnd)}, when the current period ends. Until then you keep ${sub.plan.name}.`,
      `After that it costs ${priceText(price)}.`,
    )
  const lost = losses(comparePlans(currentPlan?.entitlements ?? [], target.entitlements))
  if (lost.length > 0)
    lines.push(
      `${kind === 'downgrade' ? 'From then on' : 'Now'} you lose or get less of: ${lost.map((d) => `${d.name} (${d.from} becomes ${d.to})`).join('; ')}.`,
    )
  return {
    title: `${kind === 'downgrade' ? 'Move down to' : 'Change to'} ${target.name}?`,
    lines,
    confirmLabel:
      kind === 'downgrade' ? `Schedule the change to ${target.name}` : `Change to ${target.name}`,
    done:
      kind === 'downgrade'
        ? `The change to ${target.name} is scheduled.`
        : `The plan is now ${target.name}.`,
    request: {
      method: 'POST',
      path: 'billing/subscription/change',
      body: { planSlug: target.slug, interval },
    },
  }
}

export function cancelConfirmation(sub: Subscription, reason?: string): Confirmation {
  const trimmed = reason?.trim()
  return {
    title: 'Cancel at the end of the period?',
    lines: [
      `The subscription stays fully active until ${day(sub.currentPeriodEnd)}, then it ends and the store becomes read-only.`,
      'You are not charged again. Until that date you can resume it with one click.',
    ],
    confirmLabel: `Cancel on ${day(sub.currentPeriodEnd)}`,
    done: `The subscription will end on ${day(sub.currentPeriodEnd)}.`,
    request: {
      method: 'POST',
      path: 'billing/subscription/cancel',
      body: trimmed ? { reason: trimmed.slice(0, 500) } : {},
    },
  }
}

export function resumeConfirmation(sub: Subscription): Confirmation {
  return {
    title: 'Keep the subscription?',
    lines: [
      `The cancellation is undone. ${sub.plan.name} renews on ${day(sub.currentPeriodEnd)} at ${priceText(sub.price)}.`,
    ],
    confirmLabel: 'Keep my subscription',
    done: 'The subscription will continue.',
    request: { method: 'POST', path: 'billing/subscription/resume' },
  }
}

export function subscribeConfirmation(
  plan: BillingPlan,
  interval: PlanPrice['interval'],
): Confirmation | null {
  const price = priceFor(plan, interval)
  if (!price) return null
  return {
    title: `Subscribe to ${plan.name}?`,
    lines:
      price.amount === 0
        ? [`${plan.name} is free. It starts now, with no trial.`]
        : [
            `${plan.name} starts now, with no trial, at ${priceText(price)}.`,
            'An invoice is opened and due in 7 days. Until it is paid the subscription shows as payment due.',
          ],
    confirmLabel: `Subscribe to ${plan.name}`,
    done: `You are subscribed to ${plan.name}.`,
    request: {
      method: 'POST',
      path: 'billing/subscription',
      body: { planSlug: plan.slug, interval },
    },
  }
}

export function buyAddonConfirmation(offer: AddonOffer, quantity = 1): Confirmation {
  const total = offer.price * quantity
  return {
    title: `Buy ${offer.name}?`,
    lines: [
      `${quantity} × ${offer.name} costs ${money(total)}${offer.billing === 'monthly' ? ' every month' : ', once'}.`,
      'An invoice is opened. The add-on starts when the invoice is paid.',
    ],
    confirmLabel: `Buy for ${money(total)}`,
    done: `${offer.name} was ordered. It starts when its invoice is paid.`,
    request: {
      method: 'POST',
      path: 'billing/addons',
      body: { addonKey: offer.key, quantity },
    },
  }
}

export function cancelAddonConfirmation(
  purchase: AddonPurchase,
  sub: Pick<Subscription, 'currentPeriodEnd'> | null,
): Confirmation {
  const end = sub ? day(sub.currentPeriodEnd) : 'the end of the period'
  return {
    title: `Cancel ${purchase.name}?`,
    lines: [
      `The add-on works until ${end}, then it stops and what it gave you is taken away.`,
      purchase.billing === 'monthly'
        ? 'It is not renewed.'
        : 'You are not refunded for what has been paid.',
    ],
    confirmLabel: 'Cancel the add-on',
    done: `${purchase.name} will end on ${end}.`,
    request: { method: 'DELETE', path: `billing/addons/${purchase.id}` },
  }
}

// ---- invoices ------------------------------------------------------------------------------

export const INVOICE_STATUS: Record<
  string,
  { word: string; tone: 'good' | 'warn' | 'quiet' | 'bad' }
> = {
  paid: { word: 'Paid', tone: 'good' },
  open: { word: 'Due', tone: 'warn' },
  draft: { word: 'Draft', tone: 'quiet' },
  void: { word: 'Void', tone: 'quiet' },
  uncollectible: { word: 'Written off', tone: 'bad' },
}

export const INVOICE_REASON: Record<string, string> = {
  subscription_create: 'New subscription',
  renewal: 'Renewal',
  plan_change: 'Plan change',
  addon: 'Add-on',
}

/** `Content-Disposition: attachment; filename="INV-000123.pdf"` to a safe file name. */
export function billingInvoiceFileName(header: string | null, number: string): string {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header ?? '')
  const name = m?.[1] ? decodeURIComponent(m[1]).replace(/[^\w.\- ]/g, '') : ''
  if (name.endsWith('.pdf') && name.length > 4) return name
  return `${number.replace(/[^\w.-]/g, '') || 'invoice'}.pdf`
}
