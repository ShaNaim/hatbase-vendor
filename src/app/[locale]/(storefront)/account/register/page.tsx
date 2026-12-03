import { getTranslations } from 'next-intl/server'
import { RegisterForm } from '@/components/account/auth-forms'
import { skipIfSignedIn } from '@/features/account/guard'
import { safeCustomerNext } from '@/lib/session/customer'
import { AccountPage, accountLocale, accountMetadata } from '../page-parts'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ next?: string; token?: string }>
}

export const dynamic = 'force-dynamic'

export const generateMetadata = ({ params }: Props) => accountMetadata(params, 'registerTitle')

export default async function Page({ params, searchParams }: Props) {
  const locale = await accountLocale(params)
  const sp = await searchParams
  const next = safeCustomerNext(sp.next)
  await skipIfSignedIn(locale, next)
  const t = await getTranslations('Account')
  return (
    <AccountPage title={t('registerTitle')}>
      <p className="mt-3 text-muted-foreground">{t('registerLead')}</p>
      <RegisterForm {...(sp.next ? { next } : {})} />
    </AccountPage>
  )
}
