'use client'

import { useId, useState } from 'react'
import { Minus, Plus, ShoppingBag } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { useCartActions } from '@/features/cart/provider'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { formatInteger, localiseDigits } from '@/lib/format'
import { toAsciiDigits } from '@/features/checkout/phone'
import { useErrorText } from './use-error-text'

const MIN = 1
const MAX = 99

type Props = {
  variantId: string
  inStock: boolean
  productTitle: string
}

type Note = { kind: 'ok' | 'error'; text: string; variantId: string }

/** Quantity 1-99 and the add button. Sold out cannot be added. Results are announced. */
export function AddToCart({ variantId, inStock, productTitle }: Props) {
  const t = useTranslations('Product')
  const locale = useLocale() as Locale
  const actions = useCartActions()
  const errors = useErrorText()
  const [text, setText] = useState('1')
  const [pending, setPending] = useState(false)
  const [last, setNote] = useState<Note | null>(null)
  // Another variant is another thing: an old message is no longer about what is on screen.
  const note = last?.variantId === variantId ? last : null
  const id = useId()

  const quantity = Math.min(MAX, Math.max(MIN, Number.parseInt(toAsciiDigits(text), 10) || MIN))
  const set = (n: number) => setText(String(Math.min(MAX, Math.max(MIN, n))))

  async function add() {
    if (!actions || pending || !inStock) return
    setPending(true)
    setNote(null)
    try {
      await actions.add(variantId, quantity)
      setNote({
        kind: 'ok',
        variantId,
        text: t('added', { quantity: formatInteger(quantity, locale), title: productTitle }),
      })
    } catch (error) {
      setNote({ kind: 'error', variantId, text: errors.of(error) })
    } finally {
      setPending(false)
    }
  }

  const stepper =
    'inline-flex size-11 items-center justify-center rounded-md border-2 border-border bg-background hover:border-accent disabled:opacity-50'
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={`${id}-q`} className="block font-semibold">
            {t('quantity')}
          </label>
          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              className={stepper}
              onClick={() => set(quantity - 1)}
              disabled={!inStock || quantity <= MIN}
              aria-label={t('decrease')}
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <input
              id={`${id}-q`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={localiseDigits(text, locale)}
              onChange={(e) =>
                setText(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 2))
              }
              onBlur={() => set(quantity)}
              disabled={!inStock}
              aria-describedby={`${id}-range`}
              className="h-11 w-14 rounded-md border-2 border-border bg-background text-center text-lg font-semibold"
            />
            <button
              type="button"
              className={stepper}
              onClick={() => set(quantity + 1)}
              disabled={!inStock || quantity >= MAX}
              aria-label={t('increase')}
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
          <p id={`${id}-range`} className="sr-only">
            {t('quantityRange', {
              min: formatInteger(MIN, locale),
              max: formatInteger(MAX, locale),
            })}
          </p>
        </div>
        <Button
          type="button"
          size="lg"
          onClick={() => void add()}
          disabled={!inStock || pending || !actions}
          aria-disabled={!inStock || pending || !actions}
          className="grow sm:grow-0"
        >
          <ShoppingBag aria-hidden />
          {!inStock ? t('soldOutButton') : pending ? t('adding') : t('addToCart')}
        </Button>
      </div>
      {/* Always in the page, so a screen reader hears the change. */}
      <div role="status" aria-live="polite" className="mt-3 min-h-6">
        {note?.kind === 'ok' ? (
          <p className="font-semibold text-accent">
            {note.text}{' '}
            <Link href="/cart" className="underline">
              {t('viewCart')}
            </Link>
          </p>
        ) : null}
      </div>
      <div role="alert">
        {note?.kind === 'error' ? (
          <p className="font-semibold text-destructive">{note.text}</p>
        ) : null}
      </div>
    </div>
  )
}
