import { AdminShell } from '@/components/admin/admin-shell'
import { requireSession } from '@/lib/session/server-session'
import { SettingsFrame } from './settings-frame'
import { sectionOf } from './sections'

/** What every settings route shares: the sign-in check, the panel's frame and the section list. */
export async function SettingsPage({
  section,
  path,
  searchParams,
  title,
  description,
  children,
}: {
  section: string
  /** The address, for coming back after a sign-in. Defaults to the section's own. */
  path?: string
  searchParams: { rf?: string }
  title?: string
  description?: string
  children: React.ReactNode
}) {
  const session = await requireSession(path ?? sectionOf(section).href, searchParams)
  return (
    <AdminShell session={session} current="/admin/settings">
      <SettingsFrame
        current={section}
        {...(title ? { title } : {})}
        {...(description ? { description } : {})}
      >
        {children}
      </SettingsFrame>
    </AdminShell>
  )
}
