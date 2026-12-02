import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { BrandMark } from './brand-mark'

export function Brand({ textClassName = 'text-foreground' }: { textClassName?: string }) {
  const t = useTranslations('Common')
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 no-underline">
      <BrandMark className="size-9" />
      <span className={`text-xl font-bold tracking-tight ${textClassName}`}>{t('brand')}</span>
    </Link>
  )
}
