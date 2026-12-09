'use client'

import { Check, Copy, Eye, EyeOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { canReveal, envSnippet, maskKey, type ApiKeyRow } from '@/lib/api-keys'

type Load =
  | { state: 'loading' }
  | { state: 'ready'; keys: ApiKeyRow[] }
  | { state: 'error'; title: string; body?: string; signIn?: boolean }

export function describeKeysFailure(status: number): Extract<Load, { state: 'error' }> {
  if (status === 401)
    return {
      state: 'error',
      title: 'Your session has ended.',
      body: 'Sign in again to see your keys.',
      signIn: true,
    }
  if (status === 403)
    return {
      state: 'error',
      title: 'You do not have permission to view API keys.',
      body: 'Ask the store owner to give your role access to API keys.',
    }
  if (status === 429)
    return { state: 'error', title: 'Too many requests.', body: 'Wait a moment and try again.' }
  return {
    state: 'error',
    title: 'Could not load your keys.',
    body: 'Check that the API is running, then try again.',
  }
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      className="min-h-11"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span>{copied ? 'Copied' : label}</span>
    </Button>
  )
}

export function DevelopersPanel() {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  // Revealed secrets live in this state only: never in storage, a URL or the page's HTML.
  const [revealed, setRevealed] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [revealError, setRevealError] = useState<{ id: string; text: string } | null>(null)

  const fetchKeys = useCallback(async () => {
    setLoad({ state: 'loading' })
    try {
      const res = await fetch('/admin/api/api-keys?limit=100', { credentials: 'same-origin' })
      if (!res.ok) return setLoad(describeKeysFailure(res.status))
      const body = (await res.json()) as { data: ApiKeyRow[] }
      setLoad({ state: 'ready', keys: body.data })
    } catch {
      setLoad(describeKeysFailure(0))
    }
  }, [])

  useEffect(() => {
    // Load once on mount; the setState calls happen after the awaited fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchKeys()
  }, [fetchKeys])

  async function reveal(id: string) {
    setBusy(id)
    setRevealError(null)
    try {
      const res = await fetch(`/admin/api/api-keys/${id}/reveal`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      const body = (await res.json().catch(() => null)) as {
        data?: { key: string }
        error?: { message?: string }
      } | null
      if (res.ok && body?.data?.key) setRevealed((r) => ({ ...r, [id]: body.data!.key }))
      else
        setRevealError({
          id,
          text:
            res.status === 403
              ? 'You do not have permission to reveal keys.'
              : (body?.error?.message ?? 'Could not reveal the key.'),
        })
    } catch {
      setRevealError({ id, text: 'Could not reach the server.' })
    }
    setBusy(null)
  }

  const hide = (id: string) =>
    setRevealed((r) => {
      const next = { ...r }
      delete next[id]
      return next
    })

  if (load.state === 'loading')
    return (
      <p className="mt-8 text-muted-foreground" role="status">
        Loading keys…
      </p>
    )
  if (load.state === 'error')
    return (
      <div role="alert" className="mt-8 rounded-md border-2 border-destructive p-4">
        <p className="font-bold text-destructive">{load.title}</p>
        {load.body ? <p>{load.body}</p> : null}
        <div className="mt-3">
          {load.signIn ? (
            <a href="/admin/login?reason=expired&next=/admin/developers">Sign in</a>
          ) : (
            <Button type="button" variant="outline" onClick={() => void fetchKeys()}>
              Try again
            </Button>
          )}
        </div>
      </div>
    )

  const publishableTest = load.keys.find(
    (k) => k.type === 'publishable' && k.env === 'test' && k.status === 'active',
  )
  const groups = (['test', 'live'] as const).map((env) => ({
    env,
    keys: load.keys.filter((k) => k.env === env),
  }))

  return (
    <div className="mt-8 space-y-10">
      {groups.map(({ env, keys }) => (
        <section key={env} aria-labelledby={`keys-${env}`}>
          <h2 id={`keys-${env}`} className="text-xl font-bold">
            {env === 'test' ? 'Test keys' : 'Live keys'}
          </h2>
          {keys.length === 0 ? (
            <p className="mt-2 text-muted-foreground">
              {env === 'live' ? 'No live keys yet. Live mode comes later.' : 'No test keys.'}
            </p>
          ) : (
            <ul className="mt-3 space-y-4">
              {keys.map((k) => {
                const secret = revealed[k.id]
                return (
                  <li key={k.id} className="rounded-md border-2 border-border p-4">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-bold">{k.name}</span>
                      <span className="rounded-full bg-surface px-2 py-0.5 text-sm">
                        {k.type === 'publishable' ? 'Publishable' : 'Secret'}
                      </span>
                      <span className="text-sm text-muted-foreground">{k.status}</span>
                    </div>
                    {k.type === 'publishable' && k.key ? (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <code
                          className="break-all rounded bg-surface px-2 py-1"
                          data-sensitive="publishable"
                        >
                          {k.key}
                        </code>
                        <CopyButton text={k.key} label="Copy" />
                      </div>
                    ) : (
                      <div className="mt-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <code
                            className="break-all rounded bg-surface px-2 py-1"
                            data-sensitive="secret"
                          >
                            {secret ?? maskKey(k.prefix)}
                          </code>
                          {canReveal(k) ? (
                            secret ? (
                              <Button type="button" variant="outline" onClick={() => hide(k.id)}>
                                <EyeOff aria-hidden /> Hide
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                disabled={busy === k.id}
                                onClick={() => void reveal(k.id)}
                              >
                                <Eye aria-hidden /> {busy === k.id ? 'Revealing…' : 'Reveal'}
                              </Button>
                            )
                          ) : null}
                        </div>
                        {!canReveal(k) && k.type === 'secret' ? (
                          <p className="mt-2 text-sm text-muted-foreground">
                            {k.env === 'live'
                              ? 'A live secret key is shown once, when it is created.'
                              : 'This key cannot be revealed.'}
                          </p>
                        ) : null}
                        {secret ? (
                          <div className="mt-3 space-y-2">
                            <p className="text-sm text-muted-foreground">
                              Keep this secret. It is shown only here, until you hide it or leave
                              the page.
                            </p>
                            <CopyButton
                              text={envSnippet({
                                secretKey: secret,
                                publishableKey: publishableTest?.key,
                              })}
                              label="Copy as .env.local lines"
                            />
                          </div>
                        ) : null}
                        {revealError?.id === k.id ? (
                          <p role="alert" className="mt-2 font-semibold text-destructive">
                            {revealError.text}
                          </p>
                        ) : null}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
