import { AdminShell } from '@/components/admin/admin-shell'
import { requireSession } from '@/lib/session/server-session'

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function AdminHome({ searchParams }: Props) {
  const session = await requireSession('/admin', await searchParams)
  const { profile, env } = session
  return (
    <AdminShell session={session} current="/admin">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold">Welcome, {profile.staff.name}</h1>
        <div className="stitch mt-3 w-24" aria-hidden="true" />
        <p className="mt-5 text-lg text-muted-foreground">
          You are signed in to {profile.store.name} as {profile.store.role.name}, in {env} mode.
          Sign-in works; most of this panel is not built yet.
        </p>
        <h2 className="mt-8 text-xl font-bold">What to do now</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-6">
          <li>
            Open <a href="/admin/developers">Developers</a>, reveal your test secret key and copy
            the keys into <code>.env.local</code>.
          </li>
          <li>
            Run <code>pnpm seed:catalog</code> to fill the store with products.
          </li>
          <li>
            Run <code>pnpm test-recipient</code> to add your email or phone as a test recipient, so
            test-mode messages reach you.
          </li>
        </ol>
        <h2 className="mt-8 text-xl font-bold">What comes next</h2>
        <p className="mt-2 text-muted-foreground">
          The public storefront comes first, then the cart and checkout, shopper accounts, and later
          products, orders, settings and billing in this panel. Requesting live mode comes with the
          settings.
        </p>
      </div>
    </AdminShell>
  )
}
