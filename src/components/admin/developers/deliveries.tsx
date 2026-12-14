'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useDeliveries, useDelivery } from '@/features/admin/developer-queries'
import { DELIVERY_STATUS } from '@/features/admin/developers'
import { useStaffMutation, useUrlFilters } from '@/features/admin/hooks'
import type { Delivery } from '@/features/admin/types'
import { formatDateTime } from '@/lib/format'
import { Badge, EmptyState, ErrorPanel, Loading, LoadMore, Modal, Select, TextInput } from '../ui'

const FILTERS = ['status', 'event'] as const

export function DeliveryLog({ endpointId, writable }: { endpointId: string; writable: boolean }) {
  const [filters, set] = useUrlFilters(FILTERS)
  const query = useDeliveries(endpointId, filters)
  const rows = query.data?.pages.flatMap((p) => p.data) ?? []
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section aria-labelledby="deliveries">
      <h2 id="deliveries" className="text-xl font-bold">
        Delivery log
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Deliveries are kept for 30 days.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="delivery-status" className="font-semibold">
            Status
          </label>
          <Select
            id="delivery-status"
            value={filters.status}
            onChange={(e) => set({ status: e.target.value })}
          >
            <option value="">Any</option>
            {Object.entries(DELIVERY_STATUS).map(([value, s]) => (
              <option key={value} value={value}>
                {s.word}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="delivery-event" className="font-semibold">
            Event
          </label>
          <TextInput
            id="delivery-event"
            placeholder="product.updated"
            value={filters.event}
            onChange={(e) => set({ event: e.target.value.trim() })}
          />
        </div>
      </div>
      <div className="mt-4">
        {query.isError ? (
          <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
        ) : query.isPending ? (
          <Loading />
        ) : rows.length === 0 ? (
          <EmptyState title="No deliveries match" />
        ) : (
          <>
            <ul className="divide-y divide-border rounded-md border-2 border-border">
              {rows.map((d) => (
                <DeliveryRow key={d.id} delivery={d} onOpen={() => setOpen(d.id)} />
              ))}
            </ul>
            <LoadMore
              shown={rows.length}
              hasMore={!!query.hasNextPage}
              loading={query.isFetchingNextPage}
              onMore={() => void query.fetchNextPage()}
              noun="deliveries"
            />
          </>
        )}
      </div>
      <Modal open={!!open} onOpenChange={(o) => !o && setOpen(null)} title="Delivery">
        {open ? <DeliveryDetail id={open} endpointId={endpointId} writable={writable} /> : null}
      </Modal>
    </section>
  )
}

function DeliveryRow({ delivery: d, onOpen }: { delivery: Delivery; onOpen: () => void }) {
  const status = DELIVERY_STATUS[d.status]
  return (
    <li data-testid="delivery" className="p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">{d.eventType}</span>
        <Badge tone={status.tone}>{status.word}</Badge>
        {d.isReplay ? <Badge>Replay</Badge> : null}
        <span className="text-sm text-muted-foreground">{formatDateTime(d.createdAt, 'en')}</span>
      </div>
      <p className="mt-1 text-sm">
        Attempt {d.attempt}
        {d.responseStatus !== null ? ` · answered ${d.responseStatus}` : ' · no answer yet'}
        {d.durationMs !== null ? ` · ${d.durationMs} ms` : ''}
        {d.nextAttemptAt ? ` · next try ${formatDateTime(d.nextAttemptAt, 'en')}` : ''}
      </p>
      {d.responseExcerpt ? (
        <p className="mt-1 break-words text-sm text-muted-foreground">
          Answer: <code>{d.responseExcerpt}</code>
        </p>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        aria-label={`Open the ${d.eventType} delivery from ${formatDateTime(d.createdAt, 'en')}`}
        onClick={onOpen}
      >
        Details
      </Button>
    </li>
  )
}

function DeliveryDetail({
  id,
  endpointId,
  writable,
}: {
  id: string
  endpointId: string
  writable: boolean
}) {
  const detail = useDelivery(id)
  // One key per opened delivery: pressing Replay twice by accident replays once.
  const key = useRef(crypto.randomUUID())
  const replay = useStaffMutation({
    mutationFn: async () =>
      (
        await staff.post<{ data: Delivery }>(`webhook-deliveries/${id}/replay`, undefined, {
          idempotencyKey: key.current,
        })
      ).data,
    success: 'The delivery was sent again. The new attempt is at the top of the log.',
    invalidate: [['developers', 'webhooks', 'deliveries', endpointId]],
  })
  if (detail.isError)
    return <ErrorPanel error={detail.error} onRetry={() => void detail.refetch()} />
  if (detail.isPending) return <Loading />
  const d = detail.data
  const status = DELIVERY_STATUS[d.status]
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{d.eventType}</span>
        <Badge tone={status.tone}>{status.word}</Badge>
      </div>
      <p className="break-all text-sm text-muted-foreground">Event {d.eventId}</p>
      <p className="text-sm">
        {d.responseStatus !== null ? `Answered ${d.responseStatus}. ` : 'No answer yet. '}
        {d.responseExcerpt ? <code className="break-words">{d.responseExcerpt}</code> : null}
      </p>
      <div>
        <p className="font-semibold">Payload</p>
        <pre
          tabIndex={0}
          aria-label="Payload"
          className="mt-1 max-h-72 overflow-auto rounded-md bg-surface p-3 text-sm"
        >
          {JSON.stringify(d.payload, null, 2)}
        </pre>
      </div>
      {writable ? (
        <div className="flex justify-end">
          <Button type="button" disabled={replay.isPending} onClick={() => replay.mutate()}>
            {replay.isPending ? 'Sending…' : 'Replay this delivery'}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
