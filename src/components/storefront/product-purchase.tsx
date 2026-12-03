'use client'

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  chooseValue,
  selectionOf,
  valueStatus,
  type VariantOption,
} from '@/features/catalog/variants'
import { variantPriceView } from '@/features/catalog/price'
import type { Locale } from '@/i18n/routing'
import { cn } from '@/lib/utils'
import { WishlistHeart } from '@/components/account/wishlist-heart'
import { AddToCart } from '@/components/commerce/add-to-cart'
import { StoreImage } from './store-image'

type Img = {
  id: string
  url: string
  alt: string
  width: number
  height: number
  renditions: Record<string, { url: string; width: number; height: number }>
}

export type PurchaseVariant = {
  id: string
  title: string
  sku: string | null
  price: number
  compareAtPrice: number | null
  inStock: boolean
  isDefault: boolean
  optionValueIds: string[]
  imageId: string | null
}

type Props = {
  images: Img[]
  options: VariantOption[]
  variants: PurchaseVariant[]
  initialVariantId: string
  /** The h1 and the description are rendered on the server and slotted in. */
  title: ReactNode
  description: ReactNode
  /** Words the server already translated, so this file needs no per-product text. */
  productTitle: string
  productId: string
}

const GALLERY_SIZES = '(min-width: 1024px) 560px, 100vw'

/**
 * Gallery, option picker and the live price/stock/SKU. The chosen variant is
 * written to `?variant=` so the choice survives a reload and can be shared.
 */
export function ProductPurchase({
  images,
  options,
  variants,
  initialVariantId,
  title,
  description,
  productTitle,
  productId,
}: Props) {
  const t = useTranslations('Product')
  const locale = useLocale() as Locale
  const initial = variants.find((v) => v.id === initialVariantId) ?? variants[0]
  const [variantId, setVariantId] = useState(initial?.id)
  const variant = variants.find((v) => v.id === variantId) ?? initial
  const [shown, setShown] = useState(() => imageIndex(images, initial?.imageId))
  const selection = useMemo(() => selectionOf(options, variant), [options, variant])
  const headingId = useId()

  const pick = useCallback(
    (next: PurchaseVariant) => {
      setVariantId(next.id)
      const at = imageIndex(images, next.imageId)
      if (at !== null) setShown(at)
      // Keep the choice in the address bar without adding history entries.
      const url = new URL(window.location.href)
      url.searchParams.set('variant', next.id)
      window.history.replaceState(window.history.state, '', url)
    },
    [images],
  )

  if (!variant) return null
  const price = variantPriceView(variant, locale)
  const current = images[shown ?? 0] ?? images[0]

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <div role="group" aria-label={t('gallery')}>
        {current ? (
          <StoreImage
            image={current}
            alt={current.alt || productTitle}
            sizes={GALLERY_SIZES}
            priority
            className="aspect-square w-full rounded-lg bg-surface object-cover"
          />
        ) : (
          <div className="aspect-square w-full rounded-lg bg-surface" />
        )}
        {images.length > 1 ? (
          <ul className="mt-3 grid grid-cols-5 gap-2">
            {images.map((img, i) => (
              <li key={img.id}>
                <button
                  type="button"
                  onClick={() => setShown(i)}
                  aria-label={t('showImage', { n: i + 1, total: images.length })}
                  aria-pressed={i === (shown ?? 0)}
                  className="block min-h-11 w-full overflow-hidden rounded-md border-2 border-border bg-surface aria-pressed:border-accent aria-pressed:ring-2 aria-pressed:ring-accent"
                >
                  <StoreImage
                    image={img}
                    alt=""
                    sizes="110px"
                    className="aspect-square size-full object-cover"
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div>
        {title}
        <div aria-live="polite" aria-atomic="true" className="mt-3">
          <p className="flex flex-wrap items-baseline gap-x-3 text-2xl">
            <span className="font-bold">{price.text}</span>
            {price.compareAt ? (
              <s className="text-lg text-muted-foreground">
                <span className="sr-only">{t('wasPrice', { price: price.compareAt })}</span>
                <span aria-hidden="true">{price.compareAt}</span>
              </s>
            ) : null}
          </p>
          <p
            className={cn(
              'mt-1 font-semibold',
              variant.inStock ? 'text-accent' : 'text-destructive',
            )}
          >
            {variant.inStock ? t('available') : t('unavailable')}
          </p>
          {variant.sku ? (
            <p className="text-sm text-muted-foreground">{t('sku', { sku: variant.sku })}</p>
          ) : null}
        </div>

        {options.length > 0 ? (
          <div className="mt-5 grid gap-4" role="group" aria-labelledby={headingId}>
            <h2 id={headingId} className="sr-only">
              {t('options')}
            </h2>
            {options.map((option) => (
              <OptionGroup
                key={option.id}
                option={option}
                variants={variants}
                selection={selection}
                onPick={(valueId) => {
                  const next = chooseValue(variants, selection, option.id, valueId)
                  if (next) pick(next)
                }}
              />
            ))}
          </div>
        ) : null}

        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <AddToCart
              variantId={variant.id}
              inStock={variant.inStock}
              productTitle={productTitle}
            />
          </div>
          <WishlistHeart
            productId={productId}
            title={productTitle}
            className="border-2 border-border"
          />
        </div>
        {description}
      </div>
    </div>
  )
}

function imageIndex(images: Img[], imageId: string | null | undefined): number | null {
  if (!imageId) return null
  const at = images.findIndex((i) => i.id === imageId)
  return at === -1 ? null : at
}

type GroupProps = {
  option: VariantOption
  variants: PurchaseVariant[]
  selection: Record<string, string>
  onPick: (valueId: string) => void
}

/**
 * One option as a radio group: arrow keys move. A value that does not exist with the
 * other choices is marked, and picking it moves them to the closest variant that has it.
 */
function OptionGroup({ option, variants, selection, onPick }: GroupProps) {
  const t = useTranslations('Product')
  const labelId = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const statuses = option.values.map((v) => valueStatus(variants, selection, option.id, v.id))
  const reachable = option.values.map(
    (v) => chooseValue(variants, selection, option.id, v.id) !== undefined,
  )
  const chosen = selection[option.id]

  const move = (from: number, step: 1 | -1) => {
    const n = option.values.length
    for (let k = 1; k <= n; k++) {
      const i = (from + step * k + n * k) % n
      if (reachable[i]) {
        refs.current[i]?.focus()
        const v = option.values[i]
        if (v) onPick(v.id)
        return
      }
    }
  }
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      move(i, 1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      move(i, -1)
    }
  }

  return (
    <div>
      <p id={labelId} className="font-semibold">
        {option.name}
      </p>
      <div role="radiogroup" aria-labelledby={labelId} className="mt-1 flex flex-wrap gap-2">
        {option.values.map((value, i) => {
          const status = statuses[i]
          const checked = chosen === value.id
          const otherCombination = status === 'unavailable'
          const dead = !reachable[i]
          return (
            <button
              key={value.id}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-disabled={dead || undefined}
              tabIndex={checked ? 0 : -1}
              onClick={() => {
                if (!dead) onPick(value.id)
              }}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                'inline-flex min-h-11 min-w-11 flex-col items-center justify-center rounded-md border-2 px-4 py-1 font-semibold',
                checked
                  ? 'border-accent bg-accent text-accent-foreground'
                  : 'border-border bg-background hover:border-accent',
                otherCombination && 'border-dashed text-muted-foreground',
                dead && 'cursor-not-allowed hover:border-border',
              )}
            >
              <span className={dead ? 'line-through' : undefined}>{value.value}</span>
              {status !== 'available' ? (
                <span className="text-xs font-normal no-underline">
                  {dead
                    ? t('variantUnavailable')
                    : otherCombination
                      ? t('variantOtherCombination')
                      : t('variantSoldOut')}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
