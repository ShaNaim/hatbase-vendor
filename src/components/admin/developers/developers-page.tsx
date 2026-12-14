import { AdminShell } from '@/components/admin/admin-shell'
import { requireSession } from '@/lib/session/server-session'
import { DevelopersFrame } from './developers-frame'
import { developerSection } from './sections'

/** What every Developers route shares: the sign-in check, the panel's frame and the part list. */
export async function DevelopersPage({
  section,
  path,
  searchParams,
  title,
  description,
  children,
}: {
  section: string
  path?: string
  searchParams: { rf?: string }
  title?: string
  description?: string
  children: React.ReactNode
}) {
  const session = await requireSession(path ?? developerSection(section).href, searchParams)
  return (
    <AdminShell session={session} current="/admin/developers">
      <DevelopersFrame
        current={section}
        {...(title ? { title } : {})}
        {...(description ? { description } : {})}
      >
        {children}
      </DevelopersFrame>
    </AdminShell>
  )
}
