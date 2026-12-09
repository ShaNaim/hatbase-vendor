'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { ORDER_STATUS_LABEL, statusActions, type StatusAction } from '@/features/admin/order-logic'
import type { OrderDetail } from '@/features/admin/types'
import { CheckRow, Field, Modal, Notice, TextArea } from '../ui'

const AREAS = [['orders']] as const

/** Moves along the API's state machine: only the edges that exist from here are offered. */
export function StatusPanel({ order }: { order: OrderDetail }) {
  const { can } = usePermissions()
  const actions = statusActions(order)
  const [asking, setAsking] = useState<StatusAction | null>(null)
  const [note, setNote] = useState('')
  const [restock, setRestock] = useState(false)

  const move = useStaffMutation({
    mutationFn: async (a: StatusAction) => {
      if (a.kind === 'confirm') return staff.post(`orders/${order.id}/confirm`, {})
      return staff.post(`orders/${order.id}/transition`, {
        to: a.to,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(a.restock && restock ? { restock: true } : {}),
      })
    },
    success: (_d, a) =>
      a.kind === 'confirm'
        ? 'Order confirmed.'
        : `Order marked ${ORDER_STATUS_LABEL[a.to].toLowerCase()}.`,
    invalidate: AREAS,
    onSuccess: () => close(),
  })

  function close() {
    setAsking(null)
    setNote('')
    setRestock(false)
  }

  const writable = can('orders:write')
  return (
    <section aria-labelledby="status-h" className="rounded-md border-2 border-border p-4">
      <h2 id="status-h" className="text-xl font-bold">
        Status
      </h2>
      {actions.length === 0 ? (
        <p className="mt-2 text-muted-foreground">
          This order is {ORDER_STATUS_LABEL[order.status].toLowerCase()}. There is no further move.
        </p>
      ) : (
        <>
          <ul className="mt-3 flex flex-wrap gap-3">
            {actions.map((a) => (
              <li key={a.id}>
                <Button
                  type="button"
                  variant={a.destructive ? 'outline' : 'default'}
                  disabled={!writable || move.isPending}
                  onClick={() => (a.destructive ? setAsking(a) : move.mutate(a))}
                >
                  {a.label}
                </Button>
              </li>
            ))}
          </ul>
          {actions.some((a) => a.help && !a.destructive) ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {actions.find((a) => a.kind === 'confirm')?.help}
            </p>
          ) : null}
        </>
      )}
      {!writable ? <Notice className="mt-3">Your role cannot change orders.</Notice> : null}

      <Modal
        open={asking !== null}
        onOpenChange={(o) => !o && close()}
        title={asking ? `${asking.label}?` : ''}
        description={asking?.help}
      >
        {asking ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              move.mutate(asking)
            }}
            className="space-y-4"
          >
            <Field label="Reason (optional)" hint="Kept on the order's timeline, for staff only.">
              {(c) => (
                <TextArea
                  {...c}
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              )}
            </Field>
            {asking.restock ? (
              <CheckRow
                label="Put the items back in stock"
                hint="Only tick this if the goods are back and sellable."
                checked={restock}
                onChange={(e) => setRestock(e.target.checked)}
              />
            ) : null}
            <div className="flex flex-wrap justify-end gap-3">
              <Button type="button" variant="ghost" onClick={close}>
                Keep it as it is
              </Button>
              <Button
                type="submit"
                className="bg-destructive hover:bg-destructive/90"
                disabled={move.isPending}
              >
                {move.isPending ? 'Working…' : asking.label}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </section>
  )
}
