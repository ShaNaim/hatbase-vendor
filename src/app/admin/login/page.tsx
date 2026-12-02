import type { Metadata } from 'next'
import { BrandMark } from '@/components/storefront/brand-mark'
import { LoginForm } from '@/components/admin/login-form'
import { safeNext } from '@/lib/session/safe-next'

export const metadata: Metadata = { title: 'Sign in' }

type Props = {
  searchParams: Promise<{ next?: string; reason?: string; store?: string; email?: string }>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const REASONS: Record<string, string> = {
  expired: 'Your session has ended. Sign in again.',
  signin: 'Sign in to continue.',
  'signed-out': 'You are signed out.',
  cookies:
    'Your browser did not keep the sign-in cookie. Allow cookies for this site and sign in again.',
}

export default async function LoginPage({ searchParams }: Props) {
  const q = await searchParams
  const next = safeNext(q.next)
  const storeId = q.store && UUID.test(q.store) ? q.store : undefined
  const reason = q.reason ? REASONS[q.reason] : undefined
  const unavailable = q.reason === 'unavailable'
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <div className="flex items-center gap-2.5">
        <BrandMark className="size-10" />
        <div className="leading-tight">
          <div className="text-xl font-bold">Mati &amp; Moni</div>
          <div className="text-sm text-muted-foreground">Store admin</div>
        </div>
      </div>
      <div className="stitch mt-3" aria-hidden="true" />
      <h1 className="mt-6 text-3xl font-bold">Sign in</h1>
      {storeId ? (
        <p className="mt-3 text-muted-foreground">
          A session belongs to one store, so switching to another store means signing in again.
        </p>
      ) : null}
      {reason ? (
        <p role="status" className="mt-3 rounded-md bg-surface p-3">
          {reason}
        </p>
      ) : null}
      {unavailable ? (
        <p role="status" className="mt-3 rounded-md bg-surface p-3">
          We could not reach the platform to renew your session. You are still signed in.{' '}
          <a href={`/admin/api/refresh?${new URLSearchParams({ next })}`}>Try again</a>.
        </p>
      ) : null}
      <LoginForm next={next} storeId={storeId} defaultEmail={q.email?.slice(0, 254)} />
      <p className="mt-6 text-sm text-muted-foreground">
        Got an invite? Open the link in the invite email to set your password first.
      </p>
    </main>
  )
}
