'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { ORDER_STATUS_LABEL, noteSchema, type NoteFormValues } from '@/features/admin/order-logic'
import { useOrderEvents } from '@/features/admin/queries'
import { formatDateTime } from '@/lib/format'
import { Badge, ErrorPanel, Field, Loading, Select, TextArea } from '../ui'

/** The words for an event type the API sends (`order.status_changed` and so on). */
function eventTitle(e: {
  type: string
  fromStatus: string | null
  toStatus: string | null
}): string {
  if (e.toStatus && e.fromStatus && e.type.includes('status'))
    return `${ORDER_STATUS_LABEL[e.fromStatus as keyof typeof ORDER_STATUS_LABEL] ?? e.fromStatus} → ${ORDER_STATUS_LABEL[e.toStatus as keyof typeof ORDER_STATUS_LABEL] ?? e.toStatus}`
  return e.type.replace(/[._]/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

function NoteForm({ orderId }: { orderId: string }) {
  const { can } = usePermissions()
  const form = useForm<NoteFormValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: { message: '', visibility: 'internal' },
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, reset } = form
  const { errors } = formState
  const add = useStaffMutation({
    mutationFn: (v: NoteFormValues) => staff.post(`orders/${orderId}/notes`, v),
    success: 'Note added.',
    invalidate: [['orders', 'events']],
    onSuccess: () => reset({ message: '', visibility: 'internal' }),
  })
  return (
    <form
      noValidate
      aria-label="Order note"
      onSubmit={handleSubmit((v) => add.mutate(v))}
      className="mt-4 space-y-3"
    >
      <fieldset disabled={!can('orders:write')} className="min-w-0 space-y-3">
        <Field label="Add a note" error={errors.message?.message}>
          {(c) => <TextArea {...c} rows={3} maxLength={2000} {...register('message')} />}
        </Field>
        <Field label="Who can see it">
          {(c) => (
            <Select {...c} {...register('visibility')}>
              <option value="internal">Staff only</option>
              <option value="customer">The customer too</option>
            </Select>
          )}
        </Field>
        <Button type="submit" disabled={add.isPending || !can('orders:write')}>
          {add.isPending ? 'Adding…' : 'Add note'}
        </Button>
      </fieldset>
    </form>
  )
}

export function Timeline({ orderId }: { orderId: string }) {
  const events = useOrderEvents(orderId)
  return (
    <section aria-labelledby="timeline-h" className="rounded-md border-2 border-border p-4">
      <h2 id="timeline-h" className="text-xl font-bold">
        Timeline
      </h2>
      {events.isError ? (
        <ErrorPanel error={events.error} onRetry={() => void events.refetch()} className="mt-3" />
      ) : events.isPending ? (
        <Loading />
      ) : events.data.length === 0 ? (
        <p className="mt-2 text-muted-foreground">Nothing has happened yet.</p>
      ) : (
        <ol className="mt-3 space-y-3" aria-label="Order history">
          {[...events.data].reverse().map((e) => (
            <li key={e.id} data-testid="timeline-event" className="border-l-4 border-accent pl-3">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {eventTitle(e)}
                {e.visibility === 'internal' ? (
                  <Badge>Staff only</Badge>
                ) : (
                  <Badge tone="good">Customer sees this</Badge>
                )}
              </p>
              {e.message ? <p className="whitespace-pre-wrap break-words">{e.message}</p> : null}
              <p className="text-sm text-muted-foreground">
                {formatDateTime(e.createdAt, 'en')} · {e.actorType}
              </p>
            </li>
          ))}
        </ol>
      )}
      <NoteForm orderId={orderId} />
    </section>
  )
}
