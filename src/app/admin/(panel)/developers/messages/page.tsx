import type { Metadata } from 'next'
import { DevelopersPage } from '@/components/admin/developers/developers-page'
import { MessagesView } from '@/components/admin/developers/messages-view'

export const metadata: Metadata = { title: 'Messages' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <DevelopersPage section="messages" searchParams={await searchParams}>
      <MessagesView />
    </DevelopersPage>
  )
}
