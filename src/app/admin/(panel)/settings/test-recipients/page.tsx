import type { Metadata } from 'next'
import { SettingsPage } from '@/components/admin/settings/settings-page'
import { TestRecipientsView } from '@/components/admin/settings/test-recipients'

export const metadata: Metadata = { title: 'Test recipients' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="test-recipients" searchParams={await searchParams}>
      <TestRecipientsView />
    </SettingsPage>
  )
}
