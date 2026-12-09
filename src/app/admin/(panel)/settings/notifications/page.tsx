import type { Metadata } from 'next'
import { NotificationsView } from '@/components/admin/settings/notifications-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Notifications' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="notifications" searchParams={await searchParams}>
      <NotificationsView />
    </SettingsPage>
  )
}
