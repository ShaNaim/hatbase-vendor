'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  SHIPMENT_STATUS_LABEL,
  SHIPMENT_TRANSITIONS,
  canAddShipment,
  emptyShipment,
  shipmentSchema,
  toShipmentCreate,
  toShipmentPatch,
  type ShipmentFormValues,
} from '@/features/admin/order-logic'
import type { OrderDetail, OrderShipment } from '@/features/admin/types'
import { formatDateTime } from '@/lib/format'
import { safeExternalUrl } from '@/lib/safe-url'
import { Badge, Field, Modal, Select, TextInput } from '../ui'

function ShipmentForm({
  orderId,
  shipment,
  onDone,
}: {
  orderId: string
  shipment?: OrderShipment
  onDone: () => void
}) {
  const form = useForm<ShipmentFormValues>({
    resolver: zodResolver(shipmentSchema),
    defaultValues: shipment
      ? {
          courier: shipment.courier,
          trackingNumber: shipment.trackingNumber ?? '',
          trackingUrl: shipment.trackingUrl ?? '',
          status: shipment.status,
        }
      : emptyShipment,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState } = form
  const { errors } = formState
  const save = useStaffMutation({
    mutationFn: (v: ShipmentFormValues) =>
      shipment
        ? staff.patch(`orders/${orderId}/shipments/${shipment.id}`, toShipmentPatch(v, shipment))
        : staff.post(`orders/${orderId}/shipments`, toShipmentCreate(v)),
    success: shipment ? 'Shipment saved.' : 'Shipment added. The order is on its way.',
    invalidate: [['orders']],
    onSuccess: onDone,
  })
  const next = shipment ? SHIPMENT_TRANSITIONS[shipment.status] : []
  return (
    <form
      noValidate
      aria-label={shipment ? 'Update shipment' : 'Add shipment'}
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
    >
      <Field label="Courier" required error={errors.courier?.message}>
        {(c) => <TextInput {...c} autoComplete="off" {...register('courier')} />}
      </Field>
      <Field label="Tracking number" error={errors.trackingNumber?.message}>
        {(c) => (
          <TextInput {...c} autoComplete="off" spellCheck={false} {...register('trackingNumber')} />
        )}
      </Field>
      <Field
        label="Tracking link"
        hint="Optional. The customer can open it from their order."
        error={errors.trackingUrl?.message}
      >
        {(c) => <TextInput {...c} type="url" autoComplete="off" {...register('trackingUrl')} />}
      </Field>
      {shipment && next.length > 0 ? (
        <Field label="Status" error={errors.status?.message}>
          {(c) => (
            <Select {...c} {...register('status')}>
              <option value={shipment.status}>
                {SHIPMENT_STATUS_LABEL[shipment.status]} (now)
              </option>
              {next.map((s) => (
                <option key={s} value={s}>
                  {SHIPMENT_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}
      {!shipment ? (
        <p className="text-sm text-muted-foreground">
          The whole order goes in this shipment. Adding it marks the order as shipped.
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : shipment ? 'Save shipment' : 'Add shipment'}
        </Button>
      </div>
    </form>
  )
}

export function ShipmentsPanel({ order }: { order: OrderDetail }) {
  const { can } = usePermissions()
  const writable = can('orders:write')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<OrderShipment | null>(null)
  return (
    <section aria-labelledby="ship-h" className="rounded-md border-2 border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ship-h" className="text-xl font-bold">
          Shipments
        </h2>
        {canAddShipment(order.status) ? (
          <Button type="button" disabled={!writable} onClick={() => setAdding(true)}>
            Add shipment
          </Button>
        ) : null}
      </div>
      {order.shipments.length === 0 ? (
        <p className="mt-2 text-muted-foreground">Nothing has been shipped yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {order.shipments.map((s) => {
            const link = safeExternalUrl(s.trackingUrl)
            return (
              <li key={s.id} data-testid="shipment" className="space-y-1 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{s.courier}</span>
                  <Badge
                    tone={
                      s.status === 'delivered' ? 'good' : s.status === 'failed' ? 'bad' : 'quiet'
                    }
                  >
                    {SHIPMENT_STATUS_LABEL[s.status]}
                  </Badge>
                </div>
                {s.trackingNumber ? <p>Tracking: {s.trackingNumber}</p> : null}
                {link ? (
                  <p>
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center"
                    >
                      Track this parcel
                    </a>
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  {s.shippedAt ? `Shipped ${formatDateTime(s.shippedAt, 'en')}` : 'Not shipped yet'}
                  {s.deliveredAt ? ` · Delivered ${formatDateTime(s.deliveredAt, 'en')}` : ''}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!writable}
                  onClick={() => setEditing(s)}
                >
                  Update shipment
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      <Modal open={adding} onOpenChange={setAdding} title="Add shipment">
        {adding ? <ShipmentForm orderId={order.id} onDone={() => setAdding(false)} /> : null}
      </Modal>
      <Modal
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Update shipment"
      >
        {editing ? (
          <ShipmentForm orderId={order.id} shipment={editing} onDone={() => setEditing(null)} />
        ) : null}
      </Modal>
    </section>
  )
}
