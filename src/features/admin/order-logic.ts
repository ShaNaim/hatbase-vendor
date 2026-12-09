import { z } from 'zod'
import { safeExternalUrl } from '@/lib/safe-url'
import { formatBdt } from '@/lib/format'
import { parsePaisa } from './money'
import type {
  ConfirmationStatus,
  OrderDetail,
  OrderPayment,
  OrderStatus,
  PaymentStatus,
  ShipmentStatus,
} from './types'

type Tone = 'good' | 'warn' | 'quiet' | 'bad'

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  returned: 'Returned',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
  expired: 'Expired',
}
export const ORDER_STATUS_TONE: Record<OrderStatus, Tone> = {
  pending: 'warn',
  confirmed: 'quiet',
  processing: 'quiet',
  shipped: 'quiet',
  delivered: 'good',
  returned: 'warn',
  refunded: 'warn',
  cancelled: 'bad',
  expired: 'bad',
}
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  pending: 'Payment pending',
  paid: 'Paid',
  partially_refunded: 'Partly refunded',
  refunded: 'Refunded',
  failed: 'Payment failed',
}
export const PAYMENT_STATUS_TONE: Record<PaymentStatus, Tone> = {
  unpaid: 'warn',
  pending: 'warn',
  paid: 'good',
  partially_refunded: 'warn',
  refunded: 'warn',
  failed: 'bad',
}
export const CONFIRMATION_LABEL: Record<ConfirmationStatus, string> = {
  not_required: 'No confirmation needed',
  awaiting: 'Awaiting confirmation',
  confirmed: 'Confirmed by customer',
  failed: 'Confirmation failed',
}
export const METHOD_LABEL = { cod: 'Cash on delivery', online: 'Online payment' } as const
export const SOURCE_LABEL = {
  storefront: 'Storefront',
  admin: 'Staff (manual)',
  api: 'API',
} as const

/** The API's status graph (read from `order-state-machine.ts`: the answer does not list it). */
export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending: ['confirmed', 'cancelled', 'expired'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['returned', 'refunded'],
  returned: ['refunded'],
  cancelled: ['refunded'],
  refunded: [],
  expired: [],
}

export type StatusAction = {
  id: string
  /** `confirm` uses the confirm call (it also settles the COD confirmation); the rest use `transition`. */
  kind: 'confirm' | 'transition'
  to: OrderStatus
  label: string
  /** Asks "are you sure?" first. */
  destructive: boolean
  /** Shows a "put the items back in stock" choice (returns only). */
  restock?: boolean
  help: string
}

type ActionOrder = Pick<OrderDetail, 'status' | 'confirmationStatus'>

/**
 * The moves a staff member is offered for an order. Only edges of the API's graph appear, minus
 * the two the API refuses on this route or never allows by hand: `refunded` (refunds do that) and
 * `expired` (the platform does that for unpaid online orders).
 */
export function statusActions(order: ActionOrder): StatusAction[] {
  const out: StatusAction[] = []
  for (const to of ORDER_TRANSITIONS[order.status]) {
    if (to === 'refunded' || to === 'expired') continue
    if (to === 'confirmed') {
      const byHand =
        order.confirmationStatus === 'awaiting' || order.confirmationStatus === 'failed'
      out.push({
        id: 'confirm',
        kind: 'confirm',
        to,
        label: byHand ? 'Confirm by hand' : 'Confirm order',
        destructive: false,
        help: byHand
          ? 'Use this after you have spoken to the customer. It settles the cash-on-delivery confirmation.'
          : 'Accept the order so it can be packed.',
      })
      continue
    }
    const label: Record<string, string> = {
      processing: 'Start processing',
      shipped: 'Mark as shipped',
      delivered: 'Mark as delivered',
      returned: 'Mark as returned',
      cancelled: 'Cancel order',
    }
    out.push({
      id: to,
      kind: 'transition',
      to,
      label: label[to] as string,
      destructive: to === 'cancelled' || to === 'returned',
      ...(to === 'returned' ? { restock: true } : {}),
      help:
        to === 'cancelled'
          ? 'Releases the reserved stock and the coupon. This cannot be undone.'
          : to === 'returned'
            ? 'The goods came back. You can put them back in stock.'
            : '',
    })
  }
  return out
}

/** Can staff still refund money on this order? The API decides the rest. */
export function canOfferRefund(order: Pick<OrderDetail, 'status' | 'payments' | 'refunds'>) {
  return refundTargets(order).length > 0
}

// ----- Refunds -----

/** Refunds that already took (or will take) money out of a payment, per the API's own rule. */
const COUNTING_REFUND = new Set(['pending', 'processing', 'succeeded', 'manual'])

export type RefundTarget = { payment: OrderPayment; refundable: number }

/** Paid payments with money left to refund: paid minus pending, processing, succeeded and manual refunds. */
export function refundTargets(order: Pick<OrderDetail, 'payments' | 'refunds'>): RefundTarget[] {
  const targets: RefundTarget[] = []
  for (const payment of order.payments) {
    if (payment.status !== 'paid') continue
    const taken = order.refunds
      .filter((r) => r.paymentId === payment.id && COUNTING_REFUND.has(r.status))
      .reduce((sum, r) => sum + r.amount, 0)
    const refundable = payment.amount - taken
    if (refundable > 0) targets.push({ payment, refundable })
  }
  return targets
}

export type AmountResult = { ok: true; paisa: number } | { ok: false; message: string }

/** Taka as typed to integer paisa, never above `max`. No floats anywhere. */
export function parseRefundAmount(input: string, max: number): AmountResult {
  if (input.trim() === '') return { ok: false, message: 'Enter the amount in taka.' }
  const paisa = parsePaisa(input)
  if (paisa === null)
    return { ok: false, message: 'Enter taka with at most two decimals, like 250 or 250.50.' }
  if (paisa <= 0) return { ok: false, message: 'The amount must be more than ৳0.' }
  if (paisa > max)
    return { ok: false, message: `The most you can refund is ${formatBdt(max, 'en')}.` }
  return { ok: true, paisa }
}

/** The refund form for one payment: the amount must fit what is left. */
export function makeRefundSchema(refundable: number) {
  return z.object({
    amount: z.string().superRefine((v, ctx) => {
      const r = parseRefundAmount(v, refundable)
      if (!r.ok) ctx.addIssue({ code: 'custom', message: r.message })
    }),
    reason: z
      .string()
      .trim()
      .min(1, 'Say why you are refunding.')
      .max(500, 'Use at most 500 characters.'),
    paymentId: z.string().min(1),
  })
}
export type RefundFormValues = z.infer<ReturnType<typeof makeRefundSchema>>

export function toRefundBody(v: RefundFormValues, refundable: number) {
  const r = parseRefundAmount(v.amount, refundable)
  if (!r.ok) throw new RangeError(r.message)
  return { amount: r.paisa, reason: v.reason.trim(), paymentId: v.paymentId }
}

export const REFUND_STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for the gateway',
  processing: 'With the gateway',
  succeeded: 'Refunded',
  failed: 'Failed',
  manual: 'Refunded in cash',
}

/** A failed refund, or one stuck with the gateway, can be tried again. */
export const canRetryRefund = (status: string) => status === 'failed' || status === 'processing'

// ----- COD payment -----

/** The amount staff collected must be the whole amount (the API has no partial collection). */
export function parseCollected(input: string, due: number): AmountResult {
  const r = parseRefundAmount(input, Number.MAX_SAFE_INTEGER)
  if (!r.ok) return r
  if (r.paisa !== due)
    return {
      ok: false,
      message: `The platform only accepts the full amount, ${formatBdt(due, 'en')}.`,
    }
  return r
}

/** The one cash-on-delivery payment that is waiting for money. */
export function payableCod(order: Pick<OrderDetail, 'status' | 'payments'>): OrderPayment | null {
  if (['cancelled', 'expired', 'returned', 'refunded'].includes(order.status)) return null
  return order.payments.find((p) => p.method === 'cod' && p.status === 'pending') ?? null
}

// ----- Shipments -----

export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
  pending: 'Pending',
  in_transit: 'In transit',
  delivered: 'Delivered',
  returned: 'Returned',
  failed: 'Failed',
}

/** The API's shipment graph, for the status choices on an existing shipment. */
export const SHIPMENT_TRANSITIONS: Readonly<Record<ShipmentStatus, readonly ShipmentStatus[]>> = {
  pending: ['in_transit', 'failed'],
  in_transit: ['delivered', 'returned', 'failed'],
  failed: ['in_transit', 'returned'],
  delivered: ['returned'],
  returned: [],
}

/** Can a shipment be added? Only for a confirmed, processing or shipped order. */
export const canAddShipment = (status: OrderStatus) =>
  status === 'confirmed' || status === 'processing' || status === 'shipped'

const trackingUrl = z
  .string()
  .trim()
  .max(500, 'Use at most 500 characters.')
  .refine(
    (v) => v === '' || safeExternalUrl(v) !== null,
    'Enter a web address starting with https://',
  )

export const shipmentSchema = z.object({
  courier: z.string().trim().min(1, 'Enter the courier.').max(100, 'Use at most 100 characters.'),
  trackingNumber: z.string().trim().max(100, 'Use at most 100 characters.'),
  trackingUrl,
  status: z.string(),
})
export type ShipmentFormValues = z.infer<typeof shipmentSchema>

export const emptyShipment: ShipmentFormValues = {
  courier: '',
  trackingNumber: '',
  trackingUrl: '',
  status: '',
}

/** Create: empty tracking fields are left out. */
export function toShipmentCreate(v: ShipmentFormValues) {
  return {
    courier: v.courier.trim(),
    ...(v.trackingNumber.trim() ? { trackingNumber: v.trackingNumber.trim() } : {}),
    ...(v.trackingUrl.trim() ? { trackingUrl: v.trackingUrl.trim() } : {}),
  }
}

/** Update: an emptied tracking field is sent as null, which clears it; the status only if it changed. */
export function toShipmentPatch(v: ShipmentFormValues, current: { status: ShipmentStatus }) {
  return {
    courier: v.courier.trim(),
    trackingNumber: v.trackingNumber.trim() || null,
    trackingUrl: v.trackingUrl.trim() || null,
    ...(v.status && v.status !== current.status ? { status: v.status as ShipmentStatus } : {}),
  }
}

// ----- Notes -----

export const noteSchema = z.object({
  message: z.string().trim().min(1, 'Write a note.').max(2000, 'Use at most 2000 characters.'),
  visibility: z.enum(['internal', 'customer']),
})
export type NoteFormValues = z.infer<typeof noteSchema>

// ----- Filters -----

export const ORDER_FILTER_KEYS = [
  'q',
  'status',
  'paymentStatus',
  'confirmationStatus',
  'paymentMethod',
  'source',
  'from',
  'to',
] as const
export type OrderFilters = Record<(typeof ORDER_FILTER_KEYS)[number], string>

/** The API wants a full date-time with an offset; shop days are Bangladesh time (+06:00). */
export function dayStart(date: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00+06:00` : undefined
}
export function dayEnd(date: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T23:59:59.999+06:00` : undefined
}

// ----- Timeline -----

/** Event types the API writes (read from its source: the spec only says "string"). */
const EVENT_TITLE: Record<string, string> = {
  placed: 'Order placed',
  note: 'Note',
  payment_attempt: 'Payment attempted',
  payment_received: 'Payment received',
  payment_collected: 'Cash collected',
  payment_session_failed: 'Payment could not start',
  refund_created: 'Refund started',
  refund_failed: 'Refund failed',
  refunded: 'Refund completed',
  confirmation_failed: 'Confirmation failed',
}

/** A short title for a timeline entry: the move for a status change, else words for the type. */
export function eventTitle(e: {
  type: string
  fromStatus: string | null
  toStatus: string | null
}): string {
  const label = (s: string) => ORDER_STATUS_LABEL[s as OrderStatus] ?? s
  if (e.type === 'status_changed' && e.toStatus)
    return e.fromStatus ? `${label(e.fromStatus)} → ${label(e.toStatus)}` : label(e.toStatus)
  return EVENT_TITLE[e.type] ?? e.type.replace(/[._]/g, ' ').replace(/^./, (c) => c.toUpperCase())
}
