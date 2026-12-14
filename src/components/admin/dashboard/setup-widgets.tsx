'use client'

import { Check, Circle } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useLiveMode, useOnboarding } from '@/features/admin/developer-queries'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { checklist, liveModeRequest, liveModeView } from '@/features/admin/onboarding'
import { ErrorPanel, Field, Loading, Modal, TextArea } from '../ui'

export function SetupChecklist() {
  const { can } = usePermissions()
  const query = useOnboarding(can('store:read'))
  if (!can('store:read')) return null
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading />
  const list = checklist(query.data)
  const body = (
    <ul className="mt-3 divide-y divide-border rounded-md border-2 border-border">
      {list.items.map((i) => (
        <li
          key={i.key}
          className="flex min-h-11 flex-wrap items-center gap-3 p-3"
          data-done={i.done}
        >
          {i.done ? (
            <Check aria-hidden className="size-5 shrink-0 text-accent" />
          ) : (
            <Circle aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          )}
          <span className={i.done ? 'text-muted-foreground line-through' : 'font-semibold'}>
            {i.label}
          </span>
          <span className="sr-only">{i.done ? ' (done)' : ' (to do)'}</span>
          {!i.done && i.href ? (
            <Link href={i.href} className="ml-auto">
              {i.hint ?? 'Open'}
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  )
  // Everything done: the list folds away, so the dashboard starts with the day's figures.
  if (list.complete)
    return (
      <details className="rounded-md border-2 border-border p-3" data-testid="setup-checklist">
        <summary className="min-h-11 cursor-pointer font-bold">
          Getting set up: all {list.total} steps are done
        </summary>
        {body}
      </details>
    )
  return (
    <section aria-labelledby="setup" data-testid="setup-checklist">
      <h2 id="setup" className="text-xl font-bold">
        Getting set up
      </h2>
      <p className="mt-1" role="status">
        {list.done} of {list.total} steps done
      </p>
      {body}
    </section>
  )
}

export function LiveModeCard() {
  const { can } = usePermissions()
  const query = useLiveMode(can('store:read'))
  const [asking, setAsking] = useState(false)
  if (!can('store:read')) return null
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading />
  const view = liveModeView(query.data)
  return (
    <section
      id="live-mode"
      aria-labelledby="live-mode-title"
      data-testid="live-mode"
      data-state={view.state}
      className="rounded-md border-2 border-border p-4"
    >
      <h2 id="live-mode-title" className="text-xl font-bold">
        {view.title}
      </h2>
      {view.lines.map((line) => (
        <p key={line} className="mt-1">
          {line}
        </p>
      ))}
      {view.canRequest && can('store:write') ? (
        <Button type="button" className="mt-3" onClick={() => setAsking(true)}>
          Request live mode
        </Button>
      ) : null}
      <Modal open={asking} onOpenChange={(o) => !o && setAsking(false)} title="Request live mode?">
        {asking ? <RequestForm onDone={() => setAsking(false)} /> : null}
      </Modal>
    </section>
  )
}

function RequestForm({ onDone }: { onDone: () => void }) {
  const [message, setMessage] = useState('')
  const plan = liveModeRequest(message)
  const send = useStaffMutation({
    mutationFn: () => staff.post(plan.request.path, plan.request.body),
    success: 'Your request was sent.',
    invalidate: [['live-mode'], ['onboarding'], ['me']],
    onSuccess: onDone,
  })
  return (
    <form
      aria-label="Request live mode"
      onSubmit={(e) => {
        e.preventDefault()
        send.mutate()
      }}
      className="space-y-4"
    >
      <ul className="list-disc space-y-2 pl-5">
        {plan.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <Field label="A note for the team" hint="Optional, up to 2000 characters.">
        {(c) => (
          <TextArea
            {...c}
            rows={3}
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Not now
        </Button>
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? 'Sending…' : plan.confirmLabel}
        </Button>
      </div>
    </form>
  )
}
