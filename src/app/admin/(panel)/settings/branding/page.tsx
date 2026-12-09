import type { Metadata } from 'next'
import { BrandingView } from '@/components/admin/settings/branding-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Branding' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="branding" searchParams={await searchParams}>
      <BrandingView />
    </SettingsPage>
  )
}
