'use client'

import { useState } from 'react'
import { reload } from '@/lib/navigate'
import { liveUnavailableReason } from '@/lib/session/env-switch'

export function EnvBadge({ env }: { env: 'test' | 'live' }) {
  return env === 'live' ? (
    <p
      className="inline-flex items-center gap-2 rounded-full bg-destructive px-3 py-1 text-sm font-bold text-primary-foreground"
      data-testid="env-badge"
    >
      <span aria-hidden="true">●</span> LIVE mode
    </p>
  ) : (
    <p
      className="inline-flex items-center gap-2 rounded-full border-2 border-accent bg-background px-3 py-1 text-sm font-bold text-accent"
      data-testid="env-badge"
    >
      <span aria-hidden="true">○</span> TEST mode
    </p>
  )
}

/** Test/live switch. Live is offered only for an approved store, otherwise the reason is shown. */
export function EnvSwitch({
  env,
  liveModeStatus,
}: {
  env: 'test' | 'live'
  liveModeStatus: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reason = liveUnavailableReason(liveModeStatus)
  const target = env === 'test' ? 'live' : 'test'

  async function change() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/admin/api/env', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ env: target }),
      })
      if (res.ok) {
        reload()
        return
      }
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
      setError(body?.error?.message ?? 'Could not switch mode.')
    } catch {
      setError('Could not reach the server.')
    }
    setBusy(false)
  }

  const blocked = target === 'live' && reason !== null
  return (
    <div className="text-sm">
      <button
        type="button"
        onClick={change}
        disabled={busy || blocked}
        aria-describedby="env-switch-note"
        className="min-h-11 rounded-md border-2 border-border bg-background px-3 font-semibold disabled:opacity-60"
      >
        Switch to {target} mode
      </button>
      <p id="env-switch-note" className="mt-1 text-muted-foreground">
        {blocked
          ? reason
          : target === 'test'
            ? 'Back to safe test data.'
            : 'Live data and live keys.'}
      </p>
      {error ? (
        <p role="alert" className="mt-1 font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
