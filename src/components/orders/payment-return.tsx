'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { useTranslations } from 'next-intl'
import { buttonVariants } from '@/components/ui/button'
import { Link, useRouter } from '@/i18n/navigation'

const noopSubscribe = () => () => undefined

/**
 * Where a payment page sends the shopper back to. The address carries `hb_order` (and a
 * status hint, `hb_payment`, which is only a hint): we go to that order's page, which
 * reads the real state from the API.
 */
export function PaymentReturn() {
  const t = useTranslations('Order')
  const router = useRouter()
  // null on the server and while hydrating; the address bar's query on the client.
  const search = useSyncExternalStore(
    noopSubscribe,
    () => window.location.search,
    () => null,
  )
  const found = search === null ? null : new URLSearchParams(search).get('hb_order')
  const id = found && /^[A-Za-z0-9_-]{1,64}$/.test(found) ? found : null
  useEffect(() => {
    if (id) router.replace(`/order/${id}?returned=1`)
  }, [id, router])

  if (search === null || id) {
    return (
      <p role="status" className="mt-8">
        {t('returning')}
      </p>
    )
  }
  return (
    <section className="mt-8 max-w-xl" role="status">
      <h1 className="text-2xl font-bold">{t('returnMissingTitle')}</h1>
      <p className="mt-2 text-muted-foreground">{t('returnMissingBody')}</p>
      <Link href="/track" className={`${buttonVariants({ size: 'lg' })} mt-5 no-underline`}>
        {t('trackLink')}
      </Link>
    </section>
  )
}
