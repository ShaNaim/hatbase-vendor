'use client'

import { useEffect, useRef, useState } from 'react'
import { navigate } from '@/lib/navigate'
import { Button } from '@/components/ui/button'

type Problem = { title: string; body?: string }

/** Maps the handler's answer to something a person can act on. */
export function describeLoginFailure(
  status: number,
  code: string | undefined,
  retryAfter?: number,
): Problem {
  if (status === 401)
    return { title: 'Email or password is wrong.', body: 'Check them and try again.' }
  if (status === 403 && code === 'TENANT_SUSPENDED')
    return {
      title: 'This store account is suspended.',
      body: 'You cannot sign in until Haatbase support lifts the suspension.',
    }
  if (status === 403)
    return {
      title: 'You are not allowed to sign in here.',
      body: 'Ask the store owner or Haatbase support.',
    }
  if (status === 429)
    return {
      title: 'Too many sign-in attempts.',
      body: retryAfter
        ? `Wait about ${Math.max(1, Math.ceil(retryAfter / 60))} minute(s) and try again.`
        : 'Wait a few minutes and try again.',
    }
  if (status === 400) return { title: 'Enter your email and your password.' }
  if (status === 502 || status === 0 || code === 'NETWORK_ERROR')
    return {
      title: 'Could not reach the platform.',
      body: 'Check that the Haatbase API is running, then try again. Your email is still here.',
    }
  return { title: 'Sign-in failed.', body: 'Try again in a moment.' }
}

export function LoginForm({
  next,
  storeId,
  defaultEmail,
}: {
  next: string
  storeId?: string
  defaultEmail?: string
}) {
  const [problem, setProblem] = useState<Problem | null>(null)
  const [busy, setBusy] = useState(false)
  const problemRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (problem) problemRef.current?.focus()
  }, [problem])

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setProblem(null)
    try {
      const res = await fetch('/admin/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: form.get('email'),
          password: form.get('password'),
          storeId,
          next,
        }),
      })
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean
        next?: string
        error?: { code?: string; retryAfter?: number }
      } | null
      if (res.ok && body?.ok) {
        // A full navigation, not router.push: the new cookies must be on the very next request.
        navigate(body.next ?? '/admin')
        return
      }
      setProblem(describeLoginFailure(res.status, body?.error?.code, body?.error?.retryAfter))
    } catch {
      setProblem(describeLoginFailure(0, 'NETWORK_ERROR'))
    }
    setBusy(false)
  }

  const input =
    'mt-1 block min-h-11 w-full rounded-md border-2 border-border bg-background px-3 py-2'
  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5" aria-label="Sign in">
      {problem ? (
        <div
          ref={problemRef}
          tabIndex={-1}
          role="alert"
          className="rounded-md border-2 border-destructive p-3 outline-none"
        >
          <p className="font-bold text-destructive">{problem.title}</p>
          {problem.body ? <p>{problem.body}</p> : null}
        </div>
      ) : null}
      <div>
        <label htmlFor="email" className="font-semibold">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={defaultEmail}
          className={input}
        />
      </div>
      <div>
        <label htmlFor="password" className="font-semibold">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={input}
        />
      </div>
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}
