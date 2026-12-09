import type { Metadata } from 'next'
import { StoreSettingsView } from '@/components/admin/settings/store-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Store settings' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="store" searchParams={await searchParams}>
      <StoreSettingsView />
    </SettingsPage>
  )
}
