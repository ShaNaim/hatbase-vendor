'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Button, buttonVariants } from '@/components/ui/button'

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const t = useTranslations('Error')
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <h1 className="text-3xl font-bold sm:text-5xl">{t('title')}</h1>
      <div className="stitch mt-4 w-24" aria-hidden="true" />
      <p className="mt-5 text-lg text-muted-foreground">{t('body')}</p>
      {error.digest ? (
        <p className="mt-2 text-sm text-muted-foreground">{t('reference', { id: error.digest })}</p>
      ) : null}
      <div className="mt-8 flex flex-wrap gap-3">
        <Button onClick={() => retry()}>{t('retry')}</Button>
        <Link href="/" className={`${buttonVariants({ variant: 'outline' })} no-underline`}>
          {t('backHome')}
        </Link>
      </div>
    </section>
  )
}
