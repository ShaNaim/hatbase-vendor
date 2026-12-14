import type { Metadata } from 'next'
import { DevelopersPage } from '@/components/admin/developers/developers-page'
import { WebhooksView } from '@/components/admin/developers/webhooks-view'

export const metadata: Metadata = { title: 'Webhooks' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <DevelopersPage section="webhooks" searchParams={await searchParams}>
      <WebhooksView />
    </DevelopersPage>
  )
}
