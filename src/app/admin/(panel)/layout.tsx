import { cookies } from 'next/headers'
import { AdminProviders } from '@/features/admin/hooks'
import { ENV_COOKIE, parseEnvCookie } from '@/lib/session/constants'

// Every signed-in page: the answers are about one person's session, so nothing is cached.
export const dynamic = 'force-dynamic'

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const env = parseEnvCookie((await cookies()).get(ENV_COOKIE)?.value)
  return <AdminProviders env={env}>{children}</AdminProviders>
}
