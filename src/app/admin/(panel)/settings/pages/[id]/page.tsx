import type { Metadata } from 'next'
import { PageEditor } from '@/components/admin/settings/pages-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Edit page' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  return (
    <SettingsPage
      section="pages"
      path={`/admin/settings/pages/${id}`}
      title="Edit page"
      searchParams={await searchParams}
    >
      <PageEditor id={id} />
    </SettingsPage>
  )
}
