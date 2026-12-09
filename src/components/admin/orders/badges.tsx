import {
  CONFIRMATION_LABEL,
  METHOD_LABEL,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_TONE,
} from '@/features/admin/order-logic'
import type { OrderRow } from '@/features/admin/types'
import { Badge } from '../ui'

/** Status, payment and (for cash on delivery) confirmation, always as words, never colour alone. */
export function OrderBadges({
  order,
}: {
  order: Pick<OrderRow, 'status' | 'paymentStatus' | 'paymentMethod' | 'confirmationStatus'>
}) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone={ORDER_STATUS_TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</Badge>
      <Badge tone={PAYMENT_STATUS_TONE[order.paymentStatus]}>
        {PAYMENT_STATUS_LABEL[order.paymentStatus]}
      </Badge>
      <Badge>{METHOD_LABEL[order.paymentMethod]}</Badge>
      {order.confirmationStatus === 'awaiting' || order.confirmationStatus === 'failed' ? (
        <Badge tone="warn">{CONFIRMATION_LABEL[order.confirmationStatus]}</Badge>
      ) : null}
    </span>
  )
}
