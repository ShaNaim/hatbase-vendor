import { getTranslations } from 'next-intl/server'
import { VerifyEmailForm } from '@/components/account/auth-forms'
import { AccountPage, accountLocale, accountMetadata } from '../page-parts'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ next?: string; token?: string }>
}

export const dynamic = 'force-dynamic'

export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'verifyTitle')

export default async function Page({ params, searchParams }: Props) {
  await accountLocale(params)
  const sp = await searchParams
  const token = sp.token?.slice(0, 600)
  const t = await getTranslations('Account')
  return (
    <AccountPage title={t('verifyTitle')}>
      <p className="mt-3 max-w-md text-muted-foreground">{t('verifyLead')}</p>
      <VerifyEmailForm {...(token ? { token } : {})} />
    </AccountPage>
  )
}
