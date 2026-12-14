'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useAuditLogs } from '@/features/admin/developer-queries'
import { ACTOR_TYPES, dayEnd, dayStart } from '@/features/admin/developers'
import { useUrlFilters } from '@/features/admin/hooks'
import type { AuditEntry } from '@/features/admin/types'
import { formatDateTime } from '@/lib/format'
import { Badge, EmptyState, ErrorPanel, Loading, LoadMore, Modal, Select, TextInput } from '../ui'

const FILTERS = ['actorType', 'action', 'targetType', 'targetId', 'env', 'from', 'to'] as const

export function AuditView() {
  const [f, set] = useUrlFilters(FILTERS)
  const query = useAuditLogs({
    actorType: f.actorType,
    action: f.action,
    targetType: f.targetType,
    targetId: f.targetId,
    env: f.env,
    from: dayStart(f.from),
    to: dayEnd(f.to),
  })
  const rows = query.data?.pages.flatMap((p) => p.data) ?? []
  const [open, setOpen] = useState<AuditEntry | null>(null)
  const text = (name: keyof typeof f, label: string, placeholder: string) => (
    <div>
      <label htmlFor={`a-${name}`} className="font-semibold">
        {label}
      </label>
      <TextInput
        id={`a-${name}`}
        placeholder={placeholder}
        value={f[name]}
        onChange={(e) => set({ [name]: e.target.value.trim() })}
      />
    </div>
  )
  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-muted-foreground">
        Who changed what, newest first. Secrets are hidden in what is recorded.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="a-actorType" className="font-semibold">
            Who
          </label>
          <Select
            id="a-actorType"
            value={f.actorType}
            onChange={(e) => set({ actorType: e.target.value })}
          >
            <option value="">Anyone</option>
            {Object.entries(ACTOR_TYPES).map(([v, w]) => (
              <option key={v} value={v}>
                {w}
              </option>
            ))}
          </Select>
        </div>
        {text('action', 'Action starts with', 'product.')}
        {text('targetType', 'Target type', 'product')}
        {text('targetId', 'Target id', '')}
        <div>
          <label htmlFor="a-env" className="font-semibold">
            Mode
          </label>
          <Select id="a-env" value={f.env} onChange={(e) => set({ env: e.target.value })}>
            <option value="">Test and live</option>
            <option value="test">Test</option>
            <option value="live">Live</option>
          </Select>
        </div>
        <div>
          <label htmlFor="a-from" className="font-semibold">
            From
          </label>
          <TextInput
            id="a-from"
            type="date"
            value={f.from}
            onChange={(e) => set({ from: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="a-to" className="font-semibold">
            To
          </label>
          <TextInput
            id="a-to"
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
        <EmptyState title="No entries match" />
      ) : (
        <>
          <ul className="divide-y divide-border rounded-md border-2 border-border">
            {rows.map((e) => (
              <li key={e.id} data-testid="audit-entry" className="p-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold">{e.action}</span>
                  {e.env ? <Badge>{e.env === 'live' ? 'Live' : 'Test'}</Badge> : null}
                  <span className="text-sm text-muted-foreground">
                    {formatDateTime(e.createdAt, 'en')}
                  </span>
                </div>
                <p className="mt-1 break-words text-sm">
                  {ACTOR_TYPES[e.actorType] ?? e.actorType}
                  {e.targetType ? ` · ${e.targetType}${e.targetId ? ` ${e.targetId}` : ''}` : ''}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Open the ${e.action} entry from ${formatDateTime(e.createdAt, 'en')}`}
                  onClick={() => setOpen(e)}
                >
                  Details
                </Button>
              </li>
            ))}
          </ul>
          <LoadMore
            shown={rows.length}
            hasMore={!!query.hasNextPage}
            loading={query.isFetchingNextPage}
            onMore={() => void query.fetchNextPage()}
            noun="entries"
          />
        </>
      )}
      <Modal open={!!open} onOpenChange={(o) => !o && setOpen(null)} title="Audit entry">
        {open ? (
          <div className="space-y-2">
            <p className="font-bold">{open.action}</p>
            <p className="text-sm">
              {ACTOR_TYPES[open.actorType] ?? open.actorType}
              {open.actorId ? ` (${open.actorId})` : ''} · {formatDateTime(open.createdAt, 'en')}
            </p>
            {open.ip ? <p className="text-sm">From {open.ip}</p> : null}
            {open.requestId ? <p className="break-all text-sm">Request {open.requestId}</p> : null}
            <p className="font-semibold">What changed</p>
            <pre
              tabIndex={0}
              aria-label="What changed"
              className="max-h-72 overflow-auto rounded-md bg-surface p-3 text-sm"
            >
              {JSON.stringify(open.changes ?? {}, null, 2)}
            </pre>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
