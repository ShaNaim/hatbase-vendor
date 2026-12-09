import type { Metadata } from 'next'
import { SettingsPage } from '@/components/admin/settings/settings-page'
import { ShippingView } from '@/components/admin/settings/shipping-settings'

export const metadata: Metadata = { title: 'Shipping' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="shipping" searchParams={await searchParams}>
      <ShippingView />
    </SettingsPage>
  )
}
