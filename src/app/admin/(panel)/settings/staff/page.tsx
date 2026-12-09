import type { Metadata } from 'next'
import { StaffView } from '@/components/admin/settings/staff-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Staff' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="staff" searchParams={await searchParams}>
      <StaffView />
    </SettingsPage>
  )
}
