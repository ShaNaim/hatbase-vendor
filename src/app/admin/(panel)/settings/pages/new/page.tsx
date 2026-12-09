import type { Metadata } from 'next'
import { PageCreate } from '@/components/admin/settings/pages-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'New page' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage
      section="pages"
      path="/admin/settings/pages/new"
      title="New page"
      searchParams={await searchParams}
    >
      <PageCreate />
    </SettingsPage>
  )
}
