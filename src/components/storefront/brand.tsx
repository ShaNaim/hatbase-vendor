import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import type { ApiImage } from '@/features/catalog/types'
import { BrandMark } from './brand-mark'
import { StoreImage } from './store-image'

type Props = {
  textClassName?: string
  /** The store's name from the API; the built-in name when the API is not reachable. */
  name?: string
  logo?: ApiImage | null
}

export function Brand({ textClassName = 'text-foreground', name, logo }: Props) {
  const t = useTranslations('Common')
  return (
    <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 no-underline">
      {logo ? (
        <StoreImage
          image={logo}
          alt=""
          sizes="36px"
          priority
          className="size-9 rounded-md object-contain"
        />
      ) : (
        <BrandMark className="size-9" />
      )}
      <span
        className={`text-base font-bold leading-tight tracking-tight sm:text-xl ${textClassName}`}
      >
        {name ?? t('brand')}
      </span>
    </Link>
  )
}
