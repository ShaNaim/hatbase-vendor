import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { buttonVariants } from '@/components/ui/button'

export default function NotFound() {
  const t = useTranslations('NotFound')
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="font-semibold text-primary">404</p>
      <h1 className="mt-2 text-3xl font-bold sm:text-5xl">{t('title')}</h1>
      <div className="stitch mt-4 w-24" aria-hidden="true" />
      <p className="mt-5 text-lg text-muted-foreground">{t('body')}</p>
      <Link href="/" className={`${buttonVariants()} mt-8 no-underline`}>
        {t('backHome')}
      </Link>
    </section>
  )
}
