import type { Metadata } from 'next'
import { DevelopersPage } from '@/components/admin/developers/developers-page'
import { WebhookDetailView } from '@/components/admin/developers/webhooks-view'

export const metadata: Metadata = { title: 'Webhook' }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rf?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { id } = await params
  return (
    <DevelopersPage
      section="webhooks"
      path={`/admin/developers/webhooks/${id}`}
      title="Webhook endpoint"
      searchParams={await searchParams}
    >
      <WebhookDetailView id={id} />
    </DevelopersPage>
  )
}
