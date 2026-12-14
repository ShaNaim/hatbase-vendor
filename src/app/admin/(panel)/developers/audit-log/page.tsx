import type { Metadata } from 'next'
import { DevelopersPage } from '@/components/admin/developers/developers-page'
import { AuditView } from '@/components/admin/developers/audit-view'

export const metadata: Metadata = { title: 'Audit log' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <DevelopersPage section="audit-log" searchParams={await searchParams}>
      <AuditView />
    </DevelopersPage>
  )
}
