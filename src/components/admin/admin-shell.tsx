import Link from 'next/link'
import { BrandMark } from '@/components/storefront/brand-mark'
import type { PanelSession } from '@/lib/session/server-session'
import { AdminNav } from './admin-nav'
import { EnvBadge, EnvSwitch } from './env-switch'
import { ShellMenu } from './shell-menu'
import { SignOutButton } from './sign-out-button'

/** The frame around every signed-in page. Server component: it only reads the profile cookie. */
export function AdminShell({
  session,
  current,
  children,
}: {
  session: PanelSession
  current: string
  children: React.ReactNode
}) {
  const { profile, env } = session
  const others = profile.stores.filter((s) => s.id !== profile.store.id)
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-md focus:bg-accent focus:px-4 focus:font-semibold focus:text-accent-foreground"
      >
        Skip to main content
      </a>
      <aside
        aria-label="Admin sidebar"
        className="relative border-b border-border bg-surface md:w-72 md:shrink-0 md:border-b-0 md:border-r"
      >
        <div className="flex items-center gap-2.5 py-3 pl-4 pr-28 md:pr-4">
          <BrandMark className="size-9" />
          <div className="leading-tight">
            <div className="text-lg font-bold">{profile.store.name}</div>
            <div className="text-sm text-muted-foreground">Store admin</div>
          </div>
        </div>
        <ShellMenu>
          <div className="stitch" aria-hidden="true" />
          <dl className="space-y-1 px-4 py-3 text-sm">
            <div className="flex gap-2">
              <dt className="text-muted-foreground">Signed in as</dt>
              <dd className="font-semibold">{profile.staff.name}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-muted-foreground">Role</dt>
              <dd className="font-semibold">{profile.store.role.name}</dd>
            </div>
          </dl>
          <div className="space-y-3 px-4 pb-3">
            <EnvBadge env={env} />
            <EnvSwitch env={env} liveModeStatus={profile.store.liveModeStatus} />
          </div>
          <AdminNav current={current} />
          {others.length > 0 ? (
            <div className="px-4 py-3">
              <h2 className="text-sm font-semibold text-muted-foreground">Other stores</h2>
              <ul className="mt-1">
                {others.map((s) => (
                  <li key={s.id}>
                    <Link
                      // A session belongs to one store (feedback 17), so this signs in again.
                      href={`/admin/login?${new URLSearchParams({ store: s.id, email: profile.staff.email })}`}
                      className="flex min-h-11 items-center"
                    >
                      Sign in to {s.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="px-4 py-3">
            <SignOutButton />
          </div>
        </ShellMenu>
      </aside>
      <main id="admin-main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        {children}
      </main>
    </div>
  )
}
