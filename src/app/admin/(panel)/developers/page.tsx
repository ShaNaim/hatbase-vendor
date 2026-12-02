import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin/admin-shell'
import { DevelopersPanel } from '@/components/admin/developers-panel'
import { requireSession } from '@/lib/session/server-session'

export const metadata: Metadata = { title: 'Developers' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function DevelopersPage({ searchParams }: Props) {
  const session = await requireSession('/admin/developers', await searchParams)
  return (
    <AdminShell session={session} current="/admin/developers">
      <div className="max-w-4xl">
        <h1 className="text-3xl font-bold">Developers</h1>
        <div className="stitch mt-3 w-24" aria-hidden="true" />
        <p className="mt-5 text-muted-foreground">
          Your API keys. Creating, rotating and revoking keys, and webhooks, come later.
        </p>
        <DevelopersPanel />
      </div>
    </AdminShell>
  )
}
