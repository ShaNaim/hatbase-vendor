'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useLocale, useTranslations } from 'next-intl'
import { useForm, useWatch } from 'react-hook-form'
import { AlertTriangle, Info } from 'lucide-react'
import { StoreImage } from '@/components/storefront/store-image'
import { Totals } from '@/components/commerce/totals'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button, buttonVariants } from '@/components/ui/button'
import { ADDRESSES_KEY, ME_KEY } from '@/features/account/keys'
import { toAddressInput } from '@/features/account/schemas'
import type { Address } from '@/features/account/types'
import { saveCheckoutFlash } from '@/features/cart/flash'
import { localise } from '@/features/catalog/localise'
import { cartKey, useCart, useCartActions, useCartContext } from '@/features/cart/provider'
import type { Cart, ShippingRates } from '@/features/cart/types'
import { DIVISIONS, districtLabel } from '@/features/checkout/districts'
import { createAttemptStore, memberRef } from '@/features/checkout/idempotency'
import { createOrderTokens } from '@/features/checkout/order-tokens'
import { normalisePhone } from '@/features/checkout/phone'
import {
  cartSignature,
  createOrderPlacer,
  type PlaceOutcome,
} from '@/features/checkout/place-order'
import { paymentRedirect } from '@/features/checkout/redirect'
import {
  checkoutSchema,
  clearDraft,
  emptyValues,
  loadDraft,
  saveDraft,
  toRequestBody,
  type CheckoutValues,
} from '@/features/checkout/schema'
import { Link, useRouter } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { formatBdt, formatInteger } from '@/lib/format'
import { ShippingOptions } from './shipping-options'

export type PaymentMethodInfo = { code: string; name: string }
export type Closed = 'read_only' | 'maintenance' | null

const noopSubscribe = () => () => undefined

const input =
  'mt-1 block min-h-11 w-full rounded-md border-2 border-border bg-background px-3 py-2 text-foreground aria-[invalid=true]:border-destructive'
const legend = 'text-lg font-bold'

type Banner =
  | { kind: 'error'; text: string; link?: 'cart' | 'shop' | 'track' }
  | { kind: 'uncertain'; text: string }
  | null

export function CheckoutForm({
  paymentMethods,
  closed,
}: {
  paymentMethods: PaymentMethodInfo[]
  closed: Closed
}) {
  const t = useTranslations('Checkout')
  const locale = useLocale() as Locale
  const router = useRouter()
  const ctx = useCartContext()
  const actions = useCartActions()
  const { cart, status, hasToken } = useCart()
  const errors = useErrorText()
  const uid = useId()

  const methods = useMemo(
    () => paymentMethods.filter((m) => m.code === 'cod' || m.code === 'online'),
    [paymentMethods],
  )

  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { ...emptyValues, paymentMethod: methods[0]?.code ?? '' },
  })
  const { register, handleSubmit, control, setValue, getValues, reset, setError, formState } = form
  const values = useWatch({ control })
  const district = values.district ?? ''
  const phoneText = values.phone ?? ''
  const phone = phoneText.trim() === '' ? null : normalisePhone(phoneText)

  // A signed-in shopper: contact from their account, saved addresses to pick from.
  const member = Boolean(ctx?.signedIn)
  const meQuery = useQuery({
    queryKey: ME_KEY,
    queryFn: () => (ctx as NonNullable<typeof ctx>).accountApi.me(),
    enabled: member,
    retry: false,
  })
  const addressesQuery = useQuery({
    queryKey: ADDRESSES_KEY,
    queryFn: () => (ctx as NonNullable<typeof ctx>).accountApi.addresses(),
    enabled: member,
    retry: false,
  })
  const saved = useMemo(() => addressesQuery.data ?? [], [addressesQuery.data])
  /** The id of the chosen saved address, "new" for typing one, null until decided. */
  const [choice, setChoice] = useState<string | null>(null)
  const [saveIt, setSaveIt] = useState(false)
  const pendingSave = useRef<CheckoutValues | null>(null)
  const prefilled = useRef(false)

  // Restore a draft after a reload (not during the server render, which has no storage).
  const restored = useRef(false)
  useEffect(() => {
    if (!ctx || restored.current) return
    restored.current = true
    const draft = loadDraft(ctx.publishableKey)
    if (draft) reset({ ...emptyValues, paymentMethod: methods[0]?.code ?? '', ...draft })
  }, [ctx, methods, reset])
  useEffect(() => {
    if (!ctx || !restored.current) return
    saveDraft(ctx.publishableKey, { ...emptyValues, ...(values as CheckoutValues) })
  }, [ctx, values])

  const pick = (a: Address) => {
    setChoice(a.id)
    setValue('name', a.name)
    setValue('phone', a.phone)
    setValue('line1', a.line1)
    setValue('line2', a.line2 ?? '')
    setValue('area', a.area ?? '')
    setValue('district', a.district)
    setValue('postalCode', a.postalCode ?? '')
  }
  const chooseNew = () => {
    setChoice('new')
    for (const f of ['line1', 'line2', 'area', 'district', 'postalCode'] as const) setValue(f, '')
  }
  // Fill what is still empty from the account, once (a restored draft wins).
  useEffect(() => {
    const me = meQuery.data
    if (!member || !me || prefilled.current || !restored.current) return
    prefilled.current = true
    if (!getValues('email') && me.email) setValue('email', me.email)
    if (!getValues('name') && me.name) setValue('name', me.name)
    if (!getValues('phone') && me.phone) setValue('phone', me.phone)
    if (!getValues('whatsappOptIn') && me.whatsappOptIn) setValue('whatsappOptIn', true)
  }, [member, meQuery.data, getValues, setValue])
  // The default saved address is chosen for them, unless they were in the middle of typing one.
  useEffect(() => {
    if (!member || choice !== null || !addressesQuery.isSuccess || !restored.current) return
    const first = saved.find((a) => a.isDefault) ?? saved[0]
    // One-time start-up from fetched data, so the state is set here rather than derived.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (getValues('line1') || !first) setChoice('new')
    else pick(first)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member, choice, addressesQuery.isSuccess, saved])

  const attempts = useMemo(() => (ctx ? createAttemptStore(ctx.publishableKey) : null), [ctx])
  // A signed-in shopper has no cart token: their attempts are tied to the cart's id instead.
  const signedIn = Boolean(ctx?.signedIn)
  const placer = useMemo(
    () =>
      ctx && attempts
        ? createOrderPlacer({
            api: ctx.api,
            attempts,
            cartToken: () => {
              if (!ctx.signedIn) return ctx.tokens.get()
              const live = ctx.queryClient.getQueryData<Cart | null>(
                cartKey(ctx.publishableKey, 'member'),
              )
              return live ? memberRef(live.id) : null
            },
          })
        : null,
    [ctx, attempts],
  )
  // An attempt kept in sessionStorage: a request may still be on its way (or was cut off).
  const earlierKey = useSyncExternalStore(
    noopSubscribe,
    () => attempts?.current()?.key ?? null,
    () => null,
  )
  const earlier = earlierKey !== null

  // Delivery options for the district; asked again when the district or the cart changes.
  const signature = cart ? cartSignature(cart) : ''
  const ratesQuery = useQuery({
    queryKey: ['rates', ctx?.publishableKey, district, signature],
    queryFn: () => {
      const token = ctx?.tokens.get()
      if (!ctx || !token) throw new Error('no cart')
      return ctx.api.shippingRates(token, district)
    },
    enabled: Boolean(ctx && cart && cart.items.length > 0 && district),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const rates: ShippingRates | undefined = ratesQuery.data
  const rateList = useMemo(() => rates?.rates ?? [], [rates])
  const chosenId = values.shippingRateId ?? ''
  const chosen = rateList.find((r) => r.id === chosenId)

  // A choice that is not in the new list is dropped; a single option is chosen for the shopper.
  useEffect(() => {
    if (!ratesQuery.isSuccess && !ratesQuery.isError) return
    const current = getValues('shippingRateId')
    if (current && !rateList.some((r) => r.id === current)) setValue('shippingRateId', '')
    if (rateList.length === 1 && !getValues('shippingRateId') && rateList[0]) {
      setValue('shippingRateId', rateList[0].id)
    }
  }, [ratesQuery.isSuccess, ratesQuery.isError, rateList, getValues, setValue])
  // No district yet: nothing to choose from.
  useEffect(() => {
    if (!district && getValues('shippingRateId')) setValue('shippingRateId', '')
  }, [district, getValues, setValue])

  // COD is hidden when the chosen rate does not allow it, and the choice moves along.
  const available = useMemo(
    () => methods.filter((m) => !(m.code === 'cod' && chosen && !chosen.codAllowed)),
    [methods, chosen],
  )
  const method = values.paymentMethod ?? ''
  useEffect(() => {
    if (available.length > 0 && !available.some((m) => m.code === method)) {
      setValue('paymentMethod', available[0]?.code ?? '')
    }
  }, [available, method, setValue])

  const [banner, setBanner] = useState<Banner>(null)
  const bannerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (banner) bannerRef.current?.focus()
  }, [banner])
  const [sending, setSending] = useState(false)
  // The order is placed and the next page is loading: the cart is already forgotten.
  const [leaving, setLeaving] = useState(false)
  const lock = useRef(false)

  async function onValid(v: CheckoutValues) {
    if (!ctx || !placer || !cart || lock.current) return
    lock.current = true
    setSending(true)
    setBanner(null)
    const returnUrl =
      v.paymentMethod === 'online' ? `${window.location.origin}/${locale}/order/return` : undefined
    const body = toRequestBody(v, returnUrl ? { returnUrl } : {})
    if (!body) {
      lock.current = false
      setSending(false)
      return
    }
    pendingSave.current = saveIt && choice === 'new' ? v : null
    try {
      const outcome = await placer.place(body, signature)
      handle(outcome)
    } finally {
      lock.current = false
      setSending(false)
    }
  }

  async function finishEarlier() {
    if (!placer || lock.current) return
    lock.current = true
    setSending(true)
    setBanner(null)
    try {
      handle(await placer.resume())
    } finally {
      lock.current = false
      setSending(false)
    }
  }

  function handle(outcome: PlaceOutcome) {
    if (!ctx || !actions) return
    if (outcome.kind === 'placed') {
      const { order, payment, accessToken } = outcome.result
      // A signed-in shopper opens their orders with the session; only a guest needs a token kept.
      if (accessToken && !ctx.signedIn)
        createOrderTokens(ctx.publishableKey).save(order.id, accessToken)
      const toSave = pendingSave.current
      if (toSave && member) {
        const input = toAddressInput({
          label: '',
          name: toSave.name,
          phone: toSave.phone,
          line1: toSave.line1,
          line2: toSave.line2,
          area: toSave.area,
          district: toSave.district,
          postalCode: toSave.postalCode,
          isDefault: saved.length === 0,
        })
        // Best effort and after the order: a failure here must never touch the order.
        if (input)
          void ctx.accountApi
            .createAddress(input)
            .then(() => ctx.queryClient.invalidateQueries({ queryKey: ADDRESSES_KEY }))
            .catch(() => undefined)
      }
      clearDraft(ctx.publishableKey)
      setLeaving(true)
      actions.forget()
      const pay = order.paymentMethod === 'online' ? paymentRedirect(payment.redirectUrl) : null
      if (pay) window.location.assign(pay)
      else router.push(`/order/${order.id}${order.paymentMethod === 'online' ? '?pay=1' : ''}`)
      return
    }
    const view = outcome.view
    if (outcome.kind === 'uncertain') {
      const sure = ['network', 'server', 'idempotencyInProgress', 'rateLimited', 'rateLimitedWait']
      setBanner({
        kind: 'uncertain',
        text: sure.includes(view.key)
          ? `${t('uncertain')} ${errors.text(view)}`
          : errors.text(view),
      })
      return
    }
    if (
      view.key === 'cartInvalid' ||
      view.key === 'insufficientStock' ||
      view.key === 'insufficientStockLines' ||
      view.key === 'outOfStock'
    ) {
      saveCheckoutFlash({ key: view.key, lines: view.lines ?? [] })
      router.push('/cart')
      return
    }
    if (view.key === 'cartAlreadyCheckedOut') actions.forget()
    if (view.key === 'cartGone') actions.forget()
    if (view.key === 'phoneRequired' || view.key === 'contactRequired') {
      setError('phone', { message: 'phoneRequired' }, { shouldFocus: true })
    } else if (view.key === 'invalidDistrict') {
      setError('district', { message: 'districtRequired' }, { shouldFocus: true })
    } else if (view.key === 'shippingRateNotAvailable') {
      setValue('shippingRateId', '')
      void ratesQuery.refetch()
    }
    setBanner({
      kind: 'error',
      text: errors.text(view),
      ...(view.kind === 'coupon' || view.kind === 'cart' ? { link: 'cart' as const } : {}),
    })
  }

  function onInvalid(fieldErrors: Record<string, unknown>) {
    // Registered text fields are focused by the form library; these two are radio groups.
    if (
      !fieldErrors.phone &&
      !fieldErrors.email &&
      !fieldErrors.name &&
      !fieldErrors.line1 &&
      !fieldErrors.district
    ) {
      const id = fieldErrors.shippingRateId
        ? `${uid}-rate`
        : fieldErrors.paymentMethod
          ? `${uid}-pay`
          : null
      if (id) document.getElementById(id)?.focus()
    }
  }

  // ---- what to show before the form ------------------------------------------------------
  if (!ctx) {
    return <Message title={t('noKeyTitle')} body={t('noKeyBody')} />
  }
  if (closed) {
    return (
      <Message
        title={closed === 'maintenance' ? t('maintenanceTitle') : t('readOnlyTitle')}
        body={closed === 'maintenance' ? t('maintenanceBody') : t('readOnlyBody')}
      />
    )
  }
  if (leaving) {
    return (
      <p role="status" aria-busy="true" className="mt-8 text-muted-foreground">
        {t('placed')}
      </p>
    )
  }
  // A signed-in shopper always has a cart: after an order that went through, it is a new, empty one.
  const cartMissing = status === 'ready' && (!cart || (signedIn && cart.items.length === 0))
  if (earlier && (!hasToken || cartMissing) && attempts?.current()?.request) {
    return (
      <section className="mt-6 max-w-xl" aria-live="polite">
        <h2 className="text-2xl font-bold">{t('earlierTitle')}</h2>
        <p className="mt-2">{t('earlierBody')}</p>
        <Button
          type="button"
          size="lg"
          className="mt-4"
          onClick={() => void finishEarlier()}
          disabled={sending}
        >
          {sending ? t('placing') : t('earlierButton')}
        </Button>
        <div ref={bannerRef} tabIndex={-1} role="alert" className="mt-3">
          {banner ? <p className="font-semibold text-destructive">{banner.text}</p> : null}
        </div>
      </section>
    )
  }
  if (!hasToken || (status === 'ready' && (!cart || cart.items.length === 0))) {
    return (
      <Message
        title={t('emptyTitle')}
        body={t('emptyBody')}
        action={{ href: '/shop', label: t('keepShopping') }}
      />
    )
  }
  if (status === 'loading' || !cart) {
    return (
      <p role="status" aria-busy="true" className="mt-8 text-muted-foreground">
        {t('loading')}
      </p>
    )
  }
  if (status === 'error') {
    return (
      <Message
        title={t('loadErrorTitle')}
        body={t('loadErrorBody')}
        action={{ href: '/cart', label: t('backToCart') }}
      />
    )
  }
  if (!cart.ok) {
    return (
      <Message
        title={t('cartProblemTitle')}
        body={t('cartProblemBody')}
        action={{ href: '/cart', label: t('backToCart') }}
      />
    )
  }

  const showFields = !(member && saved.length > 0 && choice !== 'new')

  const errorText = (name: keyof CheckoutValues) => {
    const m = formState.errors[name]?.message
    return typeof m === 'string' ? t(`errors.${m}` as never) : undefined
  }
  const err = (name: keyof CheckoutValues) => ({
    'aria-invalid': formState.errors[name] ? true : undefined,
    'aria-describedby': formState.errors[name] ? `${uid}-${name}-e` : undefined,
  })
  const fieldError = (name: keyof CheckoutValues) =>
    errorText(name) ? (
      <p id={`${uid}-${name}-e`} className="mt-1 font-semibold text-destructive">
        {errorText(name)}
      </p>
    ) : null

  const total = cart.totals.grandTotal + (chosen?.amount ?? 0)

  return (
    <form
      onSubmit={(e) => void handleSubmit(onValid, onInvalid)(e)}
      noValidate
      className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]"
    >
      <div className="grid min-w-0 gap-8">
        <div ref={bannerRef} tabIndex={-1} role="alert" className="empty:hidden">
          {banner ? (
            <div
              className={`rounded-lg border-2 p-4 ${banner.kind === 'uncertain' ? 'border-accent' : 'border-destructive'}`}
            >
              <p className="flex gap-2 font-semibold">
                {banner.kind === 'uncertain' ? (
                  <Info className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
                ) : (
                  <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
                )}
                {banner.text}
              </p>
              {banner.kind === 'error' && banner.link === 'cart' ? (
                <Link href="/cart" className="mt-2 inline-block underline">
                  {t('backToCart')}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        {earlier && !banner ? (
          <p className="flex gap-2 rounded-lg border-2 border-accent p-3" role="status">
            <Info className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
            {t('earlierNotice')}
          </p>
        ) : null}

        <fieldset className="grid gap-4">
          <legend className={legend}>{t('contact')}</legend>
          {member ? (
            <p className="text-sm text-muted-foreground">
              {t('signedInAs', { name: meQuery.data?.name ?? ctx.auth.name() ?? '' })}
            </p>
          ) : (
            <p className="text-sm">
              {t('loginPrompt')}{' '}
              <Link
                href="/account/login?next=/checkout"
                className="inline-flex min-h-11 items-center font-semibold underline"
              >
                {t('loginLink')}
              </Link>
            </p>
          )}
          <div>
            <label htmlFor={`${uid}-phone`} className="font-semibold">
              {t('phone')}
            </label>
            <input
              id={`${uid}-phone`}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="01XXXXXXXXX"
              required
              {...register('phone')}
              {...err('phone')}
              className={input}
            />
            {fieldError('phone')}
            <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
              {phone?.ok ? t('phoneWill', { phone: phone.e164 }) : t('phoneHint')}
            </p>
          </div>
          <div>
            <label htmlFor={`${uid}-email`} className="font-semibold">
              {t('email')}{' '}
              <span className="font-normal text-muted-foreground">({t('optional')})</span>
            </label>
            <input
              id={`${uid}-email`}
              type="email"
              inputMode="email"
              autoComplete="email"
              {...register('email')}
              {...err('email')}
              className={input}
            />
            {fieldError('email')}
          </div>
          <label className="flex min-h-11 items-start gap-3">
            <input
              type="checkbox"
              {...register('whatsappOptIn')}
              className="mt-1 size-5 accent-[var(--color-accent)]"
            />
            <span>{t('whatsapp')}</span>
          </label>
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className={legend}>{t('address')}</legend>
          {member && saved.length > 0 ? (
            <div role="radiogroup" aria-label={t('savedAddresses')} className="grid gap-2">
              {saved.map((a) => (
                <label
                  key={a.id}
                  className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border-2 border-border bg-background p-3 has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-accent"
                >
                  <input
                    type="radio"
                    name={`${uid}-saved`}
                    checked={choice === a.id}
                    onChange={() => pick(a)}
                    className="mt-1 size-5 accent-[var(--color-accent)]"
                  />
                  <span className="grid min-w-0">
                    <span className="font-semibold">
                      {a.label || a.name}
                      {a.isDefault ? (
                        <span className="ms-2 rounded-md bg-accent px-2 py-0.5 text-sm text-accent-foreground">
                          {t('defaultTag')}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {a.line1}, {districtLabel(a.district, locale)}
                    </span>
                  </span>
                </label>
              ))}
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border-2 border-border bg-background p-3 has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-accent">
                <input
                  type="radio"
                  name={`${uid}-saved`}
                  checked={choice === 'new'}
                  onChange={chooseNew}
                  className="mt-1 size-5 accent-[var(--color-accent)]"
                />
                <span className="font-semibold">{t('useNew')}</span>
              </label>
            </div>
          ) : null}
          {showFields ? (
            <>
              <div>
                <label htmlFor={`${uid}-name`} className="font-semibold">
                  {t('name')}
                </label>
                <input
                  id={`${uid}-name`}
                  autoComplete="name"
                  required
                  {...register('name')}
                  {...err('name')}
                  className={input}
                />
                {fieldError('name')}
              </div>
              <div>
                <label htmlFor={`${uid}-line1`} className="font-semibold">
                  {t('line1')}
                </label>
                <input
                  id={`${uid}-line1`}
                  autoComplete="address-line1"
                  required
                  {...register('line1')}
                  {...err('line1')}
                  className={input}
                />
                {fieldError('line1')}
              </div>
              <div>
                <label htmlFor={`${uid}-line2`} className="font-semibold">
                  {t('line2')}{' '}
                  <span className="font-normal text-muted-foreground">({t('optional')})</span>
                </label>
                <input
                  id={`${uid}-line2`}
                  autoComplete="address-line2"
                  {...register('line2')}
                  className={input}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${uid}-area`} className="font-semibold">
                    {t('area')}{' '}
                    <span className="font-normal text-muted-foreground">({t('optional')})</span>
                  </label>
                  <input
                    id={`${uid}-area`}
                    autoComplete="address-level3"
                    {...register('area')}
                    className={input}
                  />
                </div>
                <div>
                  <label htmlFor={`${uid}-district`} className="font-semibold">
                    {t('district')}
                  </label>
                  <select
                    id={`${uid}-district`}
                    autoComplete="address-level2"
                    required
                    {...register('district')}
                    {...err('district')}
                    className={input}
                  >
                    <option value="">{t('districtPlaceholder')}</option>
                    {DIVISIONS.map((division) => (
                      <optgroup
                        key={division.id}
                        label={locale === 'bn' ? division.bn : division.name}
                      >
                        {division.districts.map((d) => (
                          <option key={d.name} value={d.name}>
                            {locale === 'bn' ? d.bn : d.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {fieldError('district')}
                </div>
              </div>
              <div className="sm:w-1/2">
                <label htmlFor={`${uid}-postal`} className="font-semibold">
                  {t('postalCode')}{' '}
                  <span className="font-normal text-muted-foreground">({t('optional')})</span>
                </label>
                <input
                  id={`${uid}-postal`}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  {...register('postalCode')}
                  {...err('postalCode')}
                  className={input}
                />
                {fieldError('postalCode')}
              </div>
              {member && saved.length < 20 ? (
                <label className="flex min-h-11 items-start gap-3">
                  <input
                    type="checkbox"
                    checked={saveIt}
                    onChange={(e) => setSaveIt(e.target.checked)}
                    className="mt-1 size-5 accent-[var(--color-accent)]"
                  />
                  <span>{t('saveAddress')}</span>
                </label>
              ) : null}
            </>
          ) : null}
        </fieldset>

        <fieldset className="grid gap-3" aria-busy={ratesQuery.isFetching}>
          <legend className={legend}>{t('delivery')}</legend>
          <div id={`${uid}-rate`} tabIndex={-1} className="grid gap-2 outline-none">
            <div role="status" aria-live="polite">
              {!district ? (
                <p className="text-muted-foreground">{t('chooseDistrictFirst')}</p>
              ) : ratesQuery.isFetching ? (
                <p className="text-muted-foreground">{t('loadingRates')}</p>
              ) : ratesQuery.isError ? (
                <p className="font-semibold text-destructive">
                  {errors.of(ratesQuery.error)}{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void ratesQuery.refetch()}
                  >
                    {t('retry')}
                  </button>
                </p>
              ) : rates && rateList.length === 0 ? (
                <p className="font-semibold">
                  {t('noRates', { district: districtLabel(district, locale) })}
                </p>
              ) : null}
            </div>
            {rates && rateList.length > 0 && !ratesQuery.isFetching ? (
              <ShippingOptions
                rates={rateList}
                chosen={chosenId}
                register={register('shippingRateId')}
                error={errorText('shippingRateId')}
                errorId={`${uid}-shippingRateId-e`}
              />
            ) : null}
            {fieldError('shippingRateId')}
          </div>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className={legend}>{t('payment')}</legend>
          <div id={`${uid}-pay`} tabIndex={-1} className="grid gap-2 outline-none">
            {available.length === 0 ? (
              <p className="font-semibold">{t('noPayment')}</p>
            ) : (
              available.map((m) => (
                <label
                  key={m.code}
                  className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border-2 border-border bg-background p-3 has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-accent"
                >
                  <input
                    type="radio"
                    value={m.code}
                    checked={method === m.code}
                    {...register('paymentMethod')}
                    className="mt-1 size-5 accent-[var(--color-accent)]"
                  />
                  <span className="grid">
                    <span className="font-semibold">
                      {m.code === 'cod' ? t('cod') : t('online')}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {m.code === 'cod' ? t('codHelp') : t('onlineHelp')}
                    </span>
                  </span>
                </label>
              ))
            )}
            {chosen && !chosen.codAllowed && methods.some((m) => m.code === 'cod') ? (
              <p className="text-sm text-muted-foreground">{t('codHidden')}</p>
            ) : null}
            {fieldError('paymentMethod')}
          </div>
        </fieldset>

        <div>
          <label htmlFor={`${uid}-note`} className={legend}>
            {t('note')}{' '}
            <span className="text-base font-normal text-muted-foreground">({t('optional')})</span>
          </label>
          <textarea
            id={`${uid}-note`}
            rows={3}
            {...register('customerNote')}
            {...err('customerNote')}
            className={`${input} resize-y`}
          />
          {fieldError('customerNote')}
        </div>
      </div>

      <aside aria-labelledby={`${uid}-sum`} className="kantha-card h-fit lg:sticky lg:top-4">
        <div className="relative">
          <h2 id={`${uid}-sum`} className="text-xl font-bold">
            {t('summary')}
          </h2>
          <SummaryLines cart={cart} />
          <div className="mt-4">
            <Totals
              data={{
                ...cart.totals,
                shippingTotal: chosen ? chosen.amount : null,
                grandTotal: total,
                couponCode: cart.coupon?.valid ? cart.coupon.code : null,
                freeShipping: chosen ? false : cart.totals.freeShipping,
              }}
            />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{t('totalNote')}</p>
          <Button
            type="submit"
            size="lg"
            className="mt-5 w-full"
            disabled={sending}
            aria-disabled={sending}
          >
            {sending ? t('placing') : t('placeOrder')}
          </Button>
          <Link
            href="/cart"
            className={`${buttonVariants({ variant: 'ghost' })} mt-2 w-full no-underline`}
          >
            {t('backToCart')}
          </Link>
        </div>
      </aside>
    </form>
  )
}

function Message({
  title,
  body,
  action,
}: {
  title: string
  body: string
  action?: { href: '/shop' | '/cart'; label: string }
}) {
  return (
    <section className="mt-8 max-w-xl" role="status">
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-2 text-muted-foreground">{body}</p>
      {action ? (
        <Link href={action.href} className={`${buttonVariants({ size: 'lg' })} mt-5 no-underline`}>
          {action.label}
        </Link>
      ) : null}
    </section>
  )
}

function SummaryLines({ cart }: { cart: Cart }) {
  const locale = useLocale() as Locale
  return (
    <ul className="mt-3 divide-y divide-border">
      {cart.items.map((line) => {
        const title = localise(line.translations, locale, 'title', line.title)
        return (
          <li key={line.id} className="flex gap-3 py-3">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-background">
              {line.image ? (
                <StoreImage
                  image={line.image}
                  alt=""
                  sizes="56px"
                  className="size-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="leading-snug" lang={title?.lang}>
                {title?.text}
              </p>
              {line.variantTitle ? (
                <p className="text-sm text-muted-foreground">{line.variantTitle}</p>
              ) : null}
              <p className="text-sm text-muted-foreground">
                × {formatInteger(line.quantity, locale)}
              </p>
            </div>
            <p className="font-semibold">{formatBdt(line.total, locale)}</p>
          </li>
        )
      })}
    </ul>
  )
}
