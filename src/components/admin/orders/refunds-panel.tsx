'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { errorLine } from '@/features/admin/errors'
import { useAdminEnv, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  attemptsFor,
  createIdempotentSubmitter,
  type SubmitOutcome,
} from '@/features/admin/idempotent-submit'
import { paisaToInput } from '@/features/admin/money'
import {
  REFUND_STATUS_LABEL,
  canRetryRefund,
  parseRefundAmount,
  refundTargets,
  type RefundTarget,
} from '@/features/admin/order-logic'
import { useToast } from '@/features/admin/toast'
import type { OrderDetail, OrderRefund } from '@/features/admin/types'
import { formatBdt, formatDateTime } from '@/lib/format'
import { Badge, Field, Modal, Select, TextArea, TextInput } from '../ui'

type Sent = { amount: number; reason: string; paymentId: string }

function RefundForm({
  order,
  targets,
  onDone,
}: {
  order: OrderDetail
  targets: RefundTarget[]
  onDone: () => void
}) {
  const env = useAdminEnv()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [submitter] = useState(() =>
    createIdempotentSubmitter<Sent, OrderRefund>({
      attempts: attemptsFor(`refund.${env}.${order.id}`),
      send: async (key, body) =>
        (
          await staff.post<{ data: OrderRefund }>(`orders/${order.id}/refunds`, body, {
            idempotencyKey: key,
          })
        ).data,
    }),
  )
  // A reload in the middle of a request leaves an attempt behind: show what was sent, locked.
  const [saved] = useState(() => submitter.stored()?.body ?? null)
  const [paymentId, setPaymentId] = useState(saved?.paymentId ?? targets[0]?.payment.id ?? '')
  const target = targets.find((t) => t.payment.id === paymentId) ?? targets[0]
  const refundable = target?.refundable ?? 0
  const [amount, setAmount] = useState(paisaToInput(saved?.amount ?? refundable))
  const [reason, setReason] = useState(saved?.reason ?? '')
  const [errors, setErrors] = useState<{ amount?: string; reason?: string }>({})
  const [busy, setBusy] = useState(false)
  /** The last attempt got no answer: the refund may exist. The form is locked until it is settled. */
  const [uncertain, setUncertain] = useState(saved !== null)
  const [failure, setFailure] = useState<string | undefined>()
  const locked = uncertain

  async function send() {
    if (locked) {
      // The same request, key and all: never what the fields say now.
      const again = submitter.resend()
      if (!again) {
        setUncertain(false)
        return
      }
      setBusy(true)
      setFailure(undefined)
      settle(await again)
      return
    }
    const a = parseRefundAmount(amount, refundable)
    const why = reason.trim()
    const next = {
      ...(a.ok ? {} : { amount: a.message }),
      ...(why ? {} : { reason: 'Say why you are refunding.' }),
    }
    setErrors(next)
    if (!a.ok || !why || !target) return
    setBusy(true)
    setFailure(undefined)
    settle(
      await submitter.submit(
        { amount: a.paisa, reason: why, paymentId: target.payment.id },
        order.id,
      ),
    )
  }

  function settle(outcome: SubmitOutcome<OrderRefund>) {
    setBusy(false)
    if (outcome.kind === 'done') {
      setUncertain(false)
      const cod = target?.payment.method === 'cod'
      toast.success(
        cod
          ? `Refund of ${formatBdt(outcome.result.amount, 'en')} recorded. Hand the cash back to the customer.`
          : `Refund of ${formatBdt(outcome.result.amount, 'en')} sent to the payment gateway.`,
      )
      void queryClient.invalidateQueries({ queryKey: ['admin', env, 'orders'] })
      onDone()
    } else if (outcome.kind === 'rejected') {
      setUncertain(false)
      setFailure(errorLine(outcome.error))
    } else {
      setUncertain(true)
    }
  }

  return (
    <form
      noValidate
      aria-label="Refund"
      onSubmit={(e) => {
        e.preventDefault()
        void send()
      }}
      className="space-y-4"
    >
      <fieldset disabled={locked || busy} className="min-w-0 space-y-4">
        {targets.length > 1 ? (
          <Field label="Refund from">
            {(c) => (
              <Select
                {...c}
                value={paymentId}
                onChange={(e) => {
                  setPaymentId(e.target.value)
                  const t = targets.find((x) => x.payment.id === e.target.value)
                  setAmount(paisaToInput(t?.refundable ?? 0))
                }}
              >
                {targets.map((t) => (
                  <option key={t.payment.id} value={t.payment.id}>
                    {t.payment.method === 'cod'
                      ? 'Cash on delivery'
                      : (t.payment.provider ?? 'Online')}{' '}
                    ({formatBdt(t.refundable, 'en')} left)
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
        <Field
          label="Amount (৳)"
          required
          hint={`Up to ${formatBdt(refundable, 'en')}. Type part of it for a partial refund.`}
          error={errors.amount}
        >
          {(c) => (
            <div className="flex gap-2">
              <TextInput
                {...c}
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setAmount(paisaToInput(refundable))}
              >
                Full amount
              </Button>
            </div>
          )}
        </Field>
        <Field label="Reason" required error={errors.reason}>
          {(c) => (
            <TextArea
              {...c}
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Field>
      </fieldset>
      <p className="text-sm text-muted-foreground">
        {target?.payment.method === 'cod'
          ? 'Cash on delivery: the refund is recorded at once and the money goes back to the customer in cash.'
          : 'Online payment: the platform asks the gateway to refund. It shows as waiting until the gateway answers.'}
      </p>
      {failure ? (
        <p role="alert" className="font-semibold text-destructive">
          {failure}
        </p>
      ) : null}
      {uncertain ? (
        <div role="alert" className="rounded-md border-2 border-destructive p-3">
          <p className="font-bold text-destructive">We did not get an answer.</p>
          <p>
            The refund may or may not have been made. Pressing &quot;Send again&quot; sends the same
            request with the same key, so it cannot be made twice.
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        {locked ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              submitter.discard()
              onDone()
            }}
          >
            Close and check the refunds first
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy || !target}>
          {busy ? 'Sending…' : locked ? 'Send again' : 'Refund'}
        </Button>
      </div>
    </form>
  )
}

export function RefundsPanel({ order }: { order: OrderDetail }) {
  const { can } = usePermissions()
  const writable = can('orders:write')
  const targets = useMemo(() => refundTargets(order), [order])
  const [open, setOpen] = useState(false)
  const retry = useStaffMutation({
    mutationFn: (r: OrderRefund) => staff.post(`orders/${order.id}/refunds/${r.id}/retry`),
    success: 'Refund queued again.',
    invalidate: [['orders']],
  })
  return (
    <section aria-labelledby="refund-h" className="rounded-md border-2 border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="refund-h" className="text-xl font-bold">
          Refunds
        </h2>
        {targets.length > 0 ? (
          <Button
            type="button"
            variant="outline"
            disabled={!writable}
            onClick={() => setOpen(true)}
          >
            Refund money
          </Button>
        ) : null}
      </div>
      {order.refunds.length === 0 ? (
        <p className="mt-2 text-muted-foreground">
          {targets.length > 0
            ? 'Nothing has been refunded.'
            : 'There is nothing to refund yet: no payment has been received.'}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {order.refunds.map((r) => (
            <li key={r.id} data-testid="refund" className="space-y-1 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{formatBdt(r.amount, 'en')}</span>
                <Badge
                  tone={
                    r.status === 'failed'
                      ? 'bad'
                      : r.status === 'pending' || r.status === 'processing'
                        ? 'warn'
                        : 'good'
                  }
                >
                  {REFUND_STATUS_LABEL[r.status] ?? r.status}
                </Badge>
              </div>
              <p>{r.reason}</p>
              {r.failureReason ? (
                <p className="text-destructive">Failed: {r.failureReason}</p>
              ) : null}
              <p className="text-sm text-muted-foreground">{formatDateTime(r.createdAt, 'en')}</p>
              {canRetryRefund(r.status) ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!writable || retry.isPending}
                  onClick={() => retry.mutate(r)}
                >
                  Retry this refund
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Refund money"
        description="Refund all or part of what the customer paid."
      >
        {open ? <RefundForm order={order} targets={targets} onDone={() => setOpen(false)} /> : null}
      </Modal>
    </section>
  )
}
