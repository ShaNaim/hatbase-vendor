'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useMessage, useMessages } from '@/features/admin/developer-queries'
import { dayEnd, dayStart, MESSAGE_STATUS, suppressionText } from '@/features/admin/developers'
import { useUrlFilters } from '@/features/admin/hooks'
import type { MessageRow } from '@/features/admin/types'
import { formatDateTime } from '@/lib/format'
import { Badge, EmptyState, ErrorPanel, Loading, LoadMore, Modal, Select, TextInput } from '../ui'

const FILTERS = ['channel', 'status', 'direction', 'q', 'eventKey', 'from', 'to'] as const

export function MessagesView() {
  const [f, set] = useUrlFilters(FILTERS)
  const query = useMessages({
    channel: f.channel,
    status: f.status,
    direction: f.direction,
    eventKey: f.eventKey,
    q: f.q,
    from: dayStart(f.from),
    to: dayEnd(f.to),
  })
  const rows = query.data?.pages.flatMap((p) => p.data) ?? []
  const [open, setOpen] = useState<string | null>(null)
  const select = (name: keyof typeof f, label: string, options: [string, string][]) => (
    <div>
      <label htmlFor={`m-${name}`} className="font-semibold">
        {label}
      </label>
      <Select id={`m-${name}`} value={f[name]} onChange={(e) => set({ [name]: e.target.value })}>
        <option value="">Any</option>
        {options.map(([v, w]) => (
          <option key={v} value={v}>
            {w}
          </option>
        ))}
      </Select>
    </div>
  )
  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-muted-foreground">
        Every email and WhatsApp message the store sent or chose not to send, newest first.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {select('channel', 'Channel', [
          ['email', 'Email'],
          ['whatsapp', 'WhatsApp'],
        ])}
        {select(
          'status',
          'Status',
          Object.entries(MESSAGE_STATUS).map(([v, s]) => [v, s.word]),
        )}
        {select('direction', 'Direction', [
          ['outbound', 'Sent by the store'],
          ['inbound', 'Received'],
        ])}
        <div>
          <label htmlFor="m-q" className="font-semibold">
            Recipient
          </label>
          <TextInput
            id="m-q"
            placeholder="name@example.com or +8801…"
            value={f.q}
            onChange={(e) => set({ q: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="m-eventKey" className="font-semibold">
            Message type
          </label>
          <TextInput
            id="m-eventKey"
            placeholder="order.confirmed"
            value={f.eventKey}
            onChange={(e) => set({ eventKey: e.target.value.trim() })}
          />
        </div>
        <div>
          <label htmlFor="m-from" className="font-semibold">
            From
          </label>
          <TextInput
            id="m-from"
            type="date"
            value={f.from}
            onChange={(e) => set({ from: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="m-to" className="font-semibold">
            To
          </label>
          <TextInput
            id="m-to"
            type="date"
            value={f.to}
            onChange={(e) => set({ to: e.target.value })}
          />
        </div>
      </div>
      {query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState title="No messages match" />
      ) : (
        <>
          <ul className="divide-y divide-border rounded-md border-2 border-border">
            {rows.map((m) => (
              <MessageItem key={m.id} message={m} onOpen={() => setOpen(m.id)} />
            ))}
          </ul>
          <LoadMore
            shown={rows.length}
            hasMore={!!query.hasNextPage}
            loading={query.isFetchingNextPage}
            onMore={() => void query.fetchNextPage()}
            noun="messages"
          />
        </>
      )}
      <Modal open={!!open} onOpenChange={(o) => !o && setOpen(null)} title="Message">
        {open ? <MessageDetail id={open} /> : null}
      </Modal>
    </div>
  )
}

function MessageItem({ message: m, onOpen }: { message: MessageRow; onOpen: () => void }) {
  const status = MESSAGE_STATUS[m.status] ?? { word: m.status, tone: 'quiet' as const }
  return (
    <li data-testid="message" className="p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">{m.channel === 'email' ? 'Email' : 'WhatsApp'}</span>
        <Badge tone={status.tone}>{status.word}</Badge>
        <span className="break-all">{m.to}</span>
        <span className="text-sm text-muted-foreground">{formatDateTime(m.createdAt, 'en')}</span>
      </div>
      <p className="mt-1 text-sm">
        {m.eventKey}
        {m.subject ? ` · ${m.subject}` : ''}
      </p>
      {m.suppressionReason ? (
        <p className="mt-1 text-sm" data-testid="reason">
          <span className="font-semibold">Why not sent:</span>{' '}
          {suppressionText(m.suppressionReason)}
        </p>
      ) : null}
      {m.error ? <p className="mt-1 text-sm text-destructive">Error: {m.error}</p> : null}
      <Button
        type="button"
        variant="ghost"
        aria-label={`Open the ${m.eventKey} message to ${m.to}`}
        onClick={onOpen}
      >
        Details
      </Button>
    </li>
  )
}

function MessageDetail({ id }: { id: string }) {
  const q = useMessage(id)
  if (q.isError) return <ErrorPanel error={q.error} onRetry={() => void q.refetch()} />
  if (q.isPending) return <Loading />
  const m = q.data
  const rows: [string, string | null][] = [
    ['Channel', m.channel],
    ['Status', MESSAGE_STATUS[m.status]?.word ?? m.status],
    ['To', m.to],
    ['From', m.from],
    ['Subject', m.subject],
    ['Type', m.eventKey],
    ['Template', m.template],
    ['For', m.audience === 'staff' ? 'Store staff' : 'A customer'],
    ['Why not sent', m.suppressionReason ? suppressionText(m.suppressionReason) : null],
    ['Error', m.error],
    ['Provider id', m.providerMessageId],
    ['Counted against the quota', m.counted ? 'Yes' : 'No'],
    ['Created', formatDateTime(m.createdAt, 'en')],
    ['Updated', formatDateTime(m.updatedAt, 'en')],
  ]
  return (
    <dl className="space-y-2">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm font-semibold text-muted-foreground">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
    </dl>
  )
}
