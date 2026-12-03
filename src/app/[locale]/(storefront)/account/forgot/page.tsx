import { getTranslations } from 'next-intl/server'
import { ForgotForm } from '@/components/account/auth-forms'
import { AccountPage, accountLocale, accountMetadata } from '../page-parts'

type Props = {
  params: Promise<{ locale: string }>
}

export const dynamic = 'force-dynamic'

export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'forgotTitle')

export default async function Page({ params }: Props) {
  await accountLocale(params)

  const t = await getTranslations('Account')
  return (
    <AccountPage title={t('forgotTitle')}>
      <p className="mt-3 max-w-md text-muted-foreground">{t('forgotLead')}</p>
      <ForgotForm />
    </AccountPage>
  )
}
