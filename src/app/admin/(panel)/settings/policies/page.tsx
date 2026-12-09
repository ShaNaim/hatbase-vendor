import type { Metadata } from 'next'
import { PoliciesView } from '@/components/admin/settings/policies-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Policies' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="policies" searchParams={await searchParams}>
      <PoliciesView />
    </SettingsPage>
  )
}
