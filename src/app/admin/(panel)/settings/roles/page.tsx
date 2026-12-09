import type { Metadata } from 'next'
import { RolesView } from '@/components/admin/settings/roles-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Roles' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="roles" searchParams={await searchParams}>
      <RolesView />
    </SettingsPage>
  )
}
