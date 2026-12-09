import type { Metadata } from 'next'
import { PaymentsView } from '@/components/admin/settings/payments-settings'
import { SettingsPage } from '@/components/admin/settings/settings-page'

export const metadata: Metadata = { title: 'Payments' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <SettingsPage section="payments" searchParams={await searchParams}>
      <PaymentsView />
    </SettingsPage>
  )
}
