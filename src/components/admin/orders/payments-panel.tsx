'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { paisaToInput } from '@/features/admin/money'
import { METHOD_LABEL, parseCollected, payableCod } from '@/features/admin/order-logic'
import type { OrderDetail, OrderPayment } from '@/features/admin/types'
import { formatBdt } from '@/lib/format'
import { Badge, Field, Modal, TextInput } from '../ui'

const PAYMENT_TONE = {
  paid: 'good',
  pending: 'warn',
  failed: 'bad',
  cancelled: 'bad',
  refunded: 'warn',
} as const

function MarkPaidForm({
  orderId,
  payment,
  onDone,
}: {
  orderId: string
  payment: OrderPayment
  onDone: () => void
}) {
  const [amount, setAmount] = useState(paisaToInput(payment.amount))
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | undefined>()
  const save = useStaffMutation({
    mutationFn: (paisa: number) =>
      staff.post(`orders/${orderId}/payments/${payment.id}/mark-paid`, {
        amount: paisa,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        collectedAt: new Date().toISOString(),
      }),
    success: 'Cash recorded as paid.',
    invalidate: [['orders'], ['customers']],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label="Mark cash as paid"
      onSubmit={(e) => {
        e.preventDefault()
        const r = parseCollected(amount, payment.amount)
        if (!r.ok) return setError(r.message)
        setError(undefined)
        save.mutate(r.paisa)
      }}
      className="space-y-4"
    >
      <Field
        label="Amount collected (৳)"
        required
        hint="The platform takes the whole amount only."
        error={error}
      >
        {(c) => (
          <TextInput
            {...c}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        )}
      </Field>
      <Field label="Receipt or reference" hint="Optional, such as the courier's cash slip.">
        {(c) => (
          <TextInput
            {...c}
            maxLength={200}
            autoComplete="off"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Mark as paid'}
        </Button>
      </div>
    </form>
  )
}

export function PaymentsPanel({ order }: { order: OrderDetail }) {
  const { can } = usePermissions()
  const writable = can('orders:write')
  const waiting = payableCod(order)
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="pay-h" className="rounded-md border-2 border-border p-4">
      <h2 id="pay-h" className="text-xl font-bold">
        Payment
      </h2>
      {order.payments.length === 0 ? (
        <p className="mt-2 text-muted-foreground">No payment has been recorded.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {order.payments.map((p) => (
            <li
              key={p.id}
              data-testid="payment"
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <div>
                <p className="font-semibold">
                  {METHOD_LABEL[p.method]}
                  {p.provider ? ` · ${p.provider}` : ''}
                </p>
                <p className="text-sm text-muted-foreground">{formatBdt(p.amount, 'en')}</p>
              </div>
              <Badge tone={PAYMENT_TONE[p.status]}>{p.status}</Badge>
            </li>
          ))}
        </ul>
      )}
      {waiting ? (
        <div className="mt-3">
          <Button type="button" disabled={!writable} onClick={() => setOpen(true)}>
            Mark cash as paid
          </Button>
        </div>
      ) : null}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Mark cash as paid"
        description="Record that the courier or the customer handed over the cash."
      >
        {open && waiting ? (
          <MarkPaidForm orderId={order.id} payment={waiting} onDone={() => setOpen(false)} />
        ) : null}
      </Modal>
    </section>
  )
}
