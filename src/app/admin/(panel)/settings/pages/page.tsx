import type { Metadata } from 'next'
import { PagesList } from '@/components/admin/settings/pages-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Pages' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="pages" searchParams={await searchParams}>
      <PagesList />
    </SettingsPage>
  )
}
