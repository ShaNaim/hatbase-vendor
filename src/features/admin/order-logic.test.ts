import { describe, expect, it } from 'vitest'
import {
  ORDER_TRANSITIONS,
  eventTitle,
  canAddShipment,
  canRetryRefund,
  dayEnd,
  dayStart,
  makeRefundSchema,
  parseCollected,
  parseRefundAmount,
  payableCod,
  refundTargets,
  shipmentSchema,
  statusActions,
  toRefundBody,
  toShipmentCreate,
  toShipmentPatch,
} from './order-logic'
import type { OrderDetail, OrderStatus } from './types'

const STATUSES = Object.keys(ORDER_TRANSITIONS) as OrderStatus[]
const act = (
  status: OrderStatus,
  confirmationStatus: OrderDetail['confirmationStatus'] = 'not_required',
) => statusActions({ status, confirmationStatus })

describe('statusActions', () => {
  it('offers only edges of the API graph, never refunded or expired', () => {
    for (const status of STATUSES) {
      for (const a of act(status)) {
        expect(ORDER_TRANSITIONS[status]).toContain(a.to)
        expect(['refunded', 'expired']).not.toContain(a.to)
      }
    }
  })

  it('lists the moves for each status', () => {
    const names = (s: OrderStatus) => act(s).map((a) => a.to)
    expect(names('pending')).toEqual(['confirmed', 'cancelled'])
    expect(names('confirmed')).toEqual(['processing', 'cancelled'])
    expect(names('processing')).toEqual(['shipped', 'cancelled'])
    expect(names('shipped')).toEqual(['delivered'])
    expect(names('delivered')).toEqual(['returned'])
    expect(names('returned')).toEqual([])
    expect(names('cancelled')).toEqual([])
    expect(names('refunded')).toEqual([])
    expect(names('expired')).toEqual([])
  })

  it('confirms through the confirm call, by hand while the code is unanswered', () => {
    const [confirm] = act('pending', 'awaiting')
    expect(confirm).toMatchObject({ kind: 'confirm', label: 'Confirm by hand', destructive: false })
    expect(act('pending', 'failed')[0]?.label).toBe('Confirm by hand')
    expect(act('pending', 'confirmed')[0]?.label).toBe('Confirm order')
    expect(act('confirmed')[0]?.kind).toBe('transition')
  })

  it('asks first for cancel and return, and offers restock only on return', () => {
    expect(act('pending').find((a) => a.to === 'cancelled')).toMatchObject({ destructive: true })
    expect(act('delivered')[0]).toMatchObject({ destructive: true, restock: true })
    expect(act('confirmed').find((a) => a.to === 'processing')?.destructive).toBe(false)
    expect(act('pending').some((a) => a.restock)).toBe(false)
  })
})

const payment = (over = {}) => ({
  id: 'p1',
  method: 'online' as const,
  provider: 'x',
  status: 'paid' as const,
  amount: 100_000,
  currency: 'BDT',
  redirectUrl: null,
  ...over,
})
const refund = (over = {}) => ({
  id: 'r1',
  orderId: 'o',
  paymentId: 'p1',
  amount: 30_000,
  currency: 'BDT',
  reason: 'x',
  status: 'succeeded' as const,
  source: 'admin' as const,
  providerRef: null,
  failureReason: null,
  settledAt: null,
  createdAt: '2026-12-01T00:00:00Z',
  ...over,
})

describe('refundTargets', () => {
  it('is paid minus pending, processing, succeeded and manual refunds', () => {
    const t = refundTargets({
      payments: [payment()],
      refunds: [
        refund({ amount: 10_000, status: 'succeeded' }),
        refund({ id: 'r2', amount: 5_000, status: 'pending' }),
        refund({ id: 'r3', amount: 2_000, status: 'processing' }),
        refund({ id: 'r4', amount: 1_000, status: 'manual' }),
        refund({ id: 'r5', amount: 40_000, status: 'failed' }),
      ],
    })
    expect(t).toHaveLength(1)
    expect(t[0]?.refundable).toBe(82_000)
  })

  it('skips unpaid payments, other payments refunds and fully refunded ones', () => {
    expect(refundTargets({ payments: [payment({ status: 'pending' })], refunds: [] })).toEqual([])
    expect(
      refundTargets({ payments: [payment()], refunds: [refund({ amount: 100_000 })] }),
    ).toEqual([])
    expect(
      refundTargets({
        payments: [payment()],
        refunds: [refund({ paymentId: 'other', amount: 100_000 })],
      })[0]?.refundable,
    ).toBe(100_000)
  })
})

describe('parseRefundAmount', () => {
  it('turns taka into integer paisa without floats', () => {
    expect(parseRefundAmount('250', 100_000)).toEqual({ ok: true, paisa: 25_000 })
    expect(parseRefundAmount('250.5', 100_000)).toEqual({ ok: true, paisa: 25_050 })
    expect(parseRefundAmount('৳ 1,000', 100_000)).toEqual({ ok: true, paisa: 100_000 })
    expect(parseRefundAmount('0.07', 100_000)).toEqual({ ok: true, paisa: 7 })
    expect(parseRefundAmount('19.99', 2_000)).toEqual({ ok: true, paisa: 1_999 })
  })

  it('refuses empty, zero, three decimals, signs, letters', () => {
    for (const bad of ['', '  ', '0', '0.00', '1.234', '-5', '1e3', 'abc', '12.', '1,2,3.456']) {
      expect(parseRefundAmount(bad, 100_000).ok, bad).toBe(false)
    }
  })

  it('never goes above the refundable amount, by one paisa too', () => {
    expect(parseRefundAmount('1000', 100_000).ok).toBe(true)
    const over = parseRefundAmount('1000.01', 100_000)
    expect(over).toEqual({ ok: false, message: 'The most you can refund is ৳1,000.' })
  })
})

describe('refund form', () => {
  const schema = makeRefundSchema(50_000)
  it('checks amount and reason', () => {
    expect(schema.safeParse({ amount: '100', reason: 'Damaged', paymentId: 'p1' }).success).toBe(
      true,
    )
    expect(schema.safeParse({ amount: '501', reason: 'Damaged', paymentId: 'p1' }).success).toBe(
      false,
    )
    expect(schema.safeParse({ amount: '100', reason: '  ', paymentId: 'p1' }).success).toBe(false)
  })
  it('builds a body of integer paisa', () => {
    expect(toRefundBody({ amount: '12.34', reason: ' Late ', paymentId: 'p1' }, 50_000)).toEqual({
      amount: 1_234,
      reason: 'Late',
      paymentId: 'p1',
    })
    expect(() => toRefundBody({ amount: '999', reason: 'x', paymentId: 'p1' }, 50_000)).toThrow()
  })
  it('lets a failed or stuck refund be retried, not a finished one', () => {
    expect(canRetryRefund('failed')).toBe(true)
    expect(canRetryRefund('processing')).toBe(true)
    expect(canRetryRefund('succeeded')).toBe(false)
    expect(canRetryRefund('manual')).toBe(false)
  })
})

describe('cash on delivery payment', () => {
  const cod = payment({ method: 'cod', status: 'pending', amount: 123_450 })
  it('accepts only the full amount', () => {
    expect(parseCollected('1234.50', 123_450)).toEqual({ ok: true, paisa: 123_450 })
    expect(parseCollected('1000', 123_450).ok).toBe(false)
    expect(parseCollected('1234.51', 123_450).ok).toBe(false)
  })
  it('finds the waiting payment unless the order is closed', () => {
    expect(payableCod({ status: 'shipped', payments: [cod] })).toBe(cod)
    expect(payableCod({ status: 'cancelled', payments: [cod] })).toBeNull()
    expect(payableCod({ status: 'shipped', payments: [{ ...cod, status: 'paid' }] })).toBeNull()
    expect(payableCod({ status: 'shipped', payments: [payment()] })).toBeNull()
  })
})

describe('shipments', () => {
  it('can be added for confirmed, processing and shipped orders only', () => {
    expect(STATUSES.filter(canAddShipment)).toEqual(['confirmed', 'processing', 'shipped'])
  })
  it('needs a courier and an https tracking link', () => {
    const ok = { courier: 'Pathao', trackingNumber: '', trackingUrl: '', status: '' }
    expect(shipmentSchema.safeParse(ok).success).toBe(true)
    expect(shipmentSchema.safeParse({ ...ok, courier: ' ' }).success).toBe(false)
    expect(shipmentSchema.safeParse({ ...ok, trackingUrl: 'javascript:alert(1)' }).success).toBe(
      false,
    )
    expect(shipmentSchema.safeParse({ ...ok, trackingUrl: 'https://t.example/1' }).success).toBe(
      true,
    )
  })
  it('leaves empty tracking out on create and clears it with null on update', () => {
    const v = { courier: ' Pathao ', trackingNumber: '', trackingUrl: '', status: '' }
    expect(toShipmentCreate(v)).toEqual({ courier: 'Pathao' })
    expect(toShipmentPatch(v, { status: 'in_transit' })).toEqual({
      courier: 'Pathao',
      trackingNumber: null,
      trackingUrl: null,
    })
    expect(toShipmentPatch({ ...v, status: 'delivered' }, { status: 'in_transit' }).status).toBe(
      'delivered',
    )
  })
})

describe('date filters', () => {
  it('make Bangladesh-time date-times with an offset', () => {
    expect(dayStart('2026-12-09')).toBe('2026-12-09T00:00:00+06:00')
    expect(dayEnd('2026-12-09')).toBe('2026-12-09T23:59:59.999+06:00')
    expect(dayStart('09/12/2026')).toBeUndefined()
    expect(dayEnd('')).toBeUndefined()
  })
})

describe('eventTitle', () => {
  it('shows the move for a status change and words for the rest', () => {
    expect(
      eventTitle({ type: 'status_changed', fromStatus: 'pending', toStatus: 'confirmed' }),
    ).toBe('Pending → Confirmed')
    expect(eventTitle({ type: 'status_changed', fromStatus: null, toStatus: 'pending' })).toBe(
      'Pending',
    )
    expect(eventTitle({ type: 'refund_created', fromStatus: null, toStatus: null })).toBe(
      'Refund started',
    )
    expect(eventTitle({ type: 'payment_collected', fromStatus: null, toStatus: null })).toBe(
      'Cash collected',
    )
  })
  it('falls back to readable words for a type it does not know', () => {
    expect(eventTitle({ type: 'courier_called', fromStatus: null, toStatus: null })).toBe(
      'Courier called',
    )
  })
})
