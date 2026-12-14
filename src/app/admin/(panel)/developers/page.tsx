import type { Metadata } from 'next'
import { DevelopersPage } from '@/components/admin/developers/developers-page'
import { ApiKeysView } from '@/components/admin/developers/api-keys-view'

export const metadata: Metadata = { title: 'API keys' }

type Props = { searchParams: Promise<{ rf?: string }> }

export default async function Page({ searchParams }: Props) {
  return (
    <DevelopersPage section="api-keys" searchParams={await searchParams}>
      <ApiKeysView />
    </DevelopersPage>
  )
}
