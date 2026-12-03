'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useLocale, useTranslations } from 'next-intl'
import { useForm, useWatch } from 'react-hook-form'
import { useErrorText } from '@/components/commerce/use-error-text'
import { Button, buttonVariants } from '@/components/ui/button'
import { useAccount } from '@/features/account/use-account'
import {
  codeRequestSchema,
  codeVerifySchema,
  forgotSchema,
  loginSchema,
  parseIdentifier,
  registerSchema,
  resetSchema,
  verifySchema,
  type LoginValues,
  type RegisterValues,
} from '@/features/account/schemas'
import { normaliseCode, normalisePhone } from '@/features/checkout/phone'
import { Link, useRouter } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { cn } from '@/lib/utils'
import { CheckField, Notice, TextField, textLink } from './fields'

function NoKey() {
  const t = useTranslations('Account')
  return (
    <section className="mt-6 max-w-xl" role="status">
      <h2 className="text-2xl font-bold">{t('noKeyTitle')}</h2>
      <p className="mt-2 text-muted-foreground">{t('noKeyBody')}</p>
    </section>
  )
}

/** A message key from a schema, in the page's words. */
function useFieldText() {
  const t = useTranslations('Account')
  return (message: unknown) => (typeof message === 'string' ? t(message as never) : undefined)
}

function useProblem() {
  const errors = useErrorText()
  const [problem, setProblem] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (problem) ref.current?.focus()
  }, [problem])
  return {
    problem,
    ref,
    show: (e: unknown) => setProblem(errors.of(e)),
    clear: () => setProblem(null),
    set: setProblem,
  }
}

// ---------------------------------------------------------------- sign in ----

export function LoginForm({ next }: { next?: string }) {
  const t = useTranslations('Account')
  const [tab, setTab] = useState<'password' | 'code'>('password')
  const uid = useId()
  const account = useAccount()
  if (!account) return <NoKey />
  const tabClass = (on: boolean) =>
    cn(
      'min-h-11 flex-1 border-b-4 px-3 py-2 font-semibold',
      on ? 'border-accent text-foreground' : 'border-transparent text-muted-foreground',
    )
  return (
    <div className="mt-6 max-w-md">
      <div role="tablist" aria-label={t('loginTitle')} className="flex border-b border-border">
        {(['password', 'code'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${uid}-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`${uid}-panel`}
            tabIndex={tab === id ? 0 : -1}
            className={tabClass(tab === id)}
            onClick={() => setTab(id)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
                setTab(id === 'password' ? 'code' : 'password')
            }}
          >
            {id === 'password' ? t('tabPassword') : t('tabCode')}
          </button>
        ))}
      </div>
      <div
        id={`${uid}-panel`}
        role="tabpanel"
        aria-labelledby={`${uid}-tab-${tab}`}
        className="mt-5"
      >
        {tab === 'password' ? <PasswordLogin next={next} /> : <CodeLogin next={next} />}
      </div>
      <p className="mt-6">
        {t('noAccount')}{' '}
        <Link
          href={next ? `/account/register?next=${encodeURIComponent(next)}` : '/account/register'}
          className={textLink}
        >
          {t('registerLink')}
        </Link>
      </p>
    </div>
  )
}

function PasswordLogin({ next }: { next?: string | undefined }) {
  const t = useTranslations('Account')
  const fieldText = useFieldText()
  const router = useRouter()
  const uid = useId()
  const account = useAccount()
  const { problem, ref, show, clear } = useProblem()
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  })
  const { register, handleSubmit, formState } = form
  const [done, setDone] = useState(false)

  async function onValid(v: LoginValues) {
    if (!account) return
    clear()
    const who = parseIdentifier(v.identifier)
    if (!who) return
    try {
      const result = await account.session.signIn(
        { kind: 'login', ...who, password: v.password },
        next,
      )
      setDone(true)
      router.replace(result.next)
    } catch (error) {
      show(error)
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(onValid)(e)} noValidate className="grid gap-4">
      <div ref={ref} tabIndex={-1} role="alert" className="empty:hidden">
        {problem ? <Notice tone="error">{problem}</Notice> : null}
      </div>
      <TextField
        id={`${uid}-id`}
        label={t('identifier')}
        hint={t('identifierHint')}
        error={fieldText(formState.errors.identifier?.message)}
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        {...register('identifier')}
      />
      <TextField
        id={`${uid}-pw`}
        type="password"
        label={t('password')}
        error={fieldText(formState.errors.password?.message)}
        autoComplete="current-password"
        {...register('password')}
      />
      <p className="text-sm text-muted-foreground">{t('cartKept')}</p>
      <Button type="submit" size="lg" disabled={formState.isSubmitting || done}>
        {formState.isSubmitting || done ? t('loggingIn') : t('loginSubmit')}
      </Button>
      <Link href="/account/forgot" className={textLink}>
        {t('forgotLink')}
      </Link>
    </form>
  )
}

const RESEND_SECONDS = 60

function CodeLogin({ next }: { next?: string | undefined }) {
  const t = useTranslations('Account')
  const fieldText = useFieldText()
  const router = useRouter()
  const uid = useId()
  const account = useAccount()
  const { problem, ref, show, clear, set } = useProblem()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [done, setDone] = useState(false)
  const phoneForm = useForm({
    resolver: zodResolver(codeRequestSchema),
    defaultValues: { phone: '' },
  })
  const codeForm = useForm({
    resolver: zodResolver(codeVerifySchema),
    defaultValues: { code: '', name: '' },
  })

  useEffect(() => {
    if (until <= now) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [until, now])
  const wait = Math.max(0, Math.ceil((until - now) / 1000))

  async function send(phoneText: string) {
    const phone = normalisePhone(phoneText)
    if (!phone.ok || !account) return
    clear()
    try {
      await account.authApi.requestOtp(phone.e164)
      setSentTo(phone.e164)
      const at = Date.now()
      setNow(at)
      setUntil(at + RESEND_SECONDS * 1000)
    } catch (error) {
      if (error instanceof HaatbaseError && error.status === 429) {
        const seconds = error.retryAfter ?? RESEND_SECONDS
        setNow(Date.now())
        setUntil(Date.now() + seconds * 1000)
      }
      show(error)
    }
  }

  async function verify(v: { code: string; name: string }) {
    if (!account || !sentTo) return
    clear()
    const code = normaliseCode(v.code)
    if (!code) return
    try {
      const result = await account.session.signIn(
        { kind: 'otp/verify', phone: sentTo, code, ...(v.name ? { name: v.name } : {}) },
        next,
      )
      setDone(true)
      router.replace(result.next)
    } catch (error) {
      show(error)
      if (error instanceof HaatbaseError && error.code === 'OTP_ATTEMPTS_EXCEEDED') set(null)
    }
  }

  const problemBox = (
    <div ref={ref} tabIndex={-1} role="alert" className="empty:hidden">
      {problem ? <Notice tone="error">{problem}</Notice> : null}
    </div>
  )

  if (!sentTo) {
    return (
      <form
        onSubmit={(e) => void phoneForm.handleSubmit((v) => send(v.phone))(e)}
        noValidate
        className="grid gap-4"
      >
        {problemBox}
        <TextField
          id={`${uid}-phone`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="01XXXXXXXXX"
          label={t('codePhone')}
          hint={t('codePhoneHint')}
          error={fieldText(phoneForm.formState.errors.phone?.message)}
          {...phoneForm.register('phone')}
        />
        <p className="text-sm text-muted-foreground">{t('codeTestNote')}</p>
        <Button type="submit" size="lg" disabled={phoneForm.formState.isSubmitting}>
          {phoneForm.formState.isSubmitting ? t('codeSending') : t('codeSend')}
        </Button>
      </form>
    )
  }
  return (
    <form onSubmit={(e) => void codeForm.handleSubmit(verify)(e)} noValidate className="grid gap-4">
      <Notice tone="ok" role="status">
        {t('codeSent', { phone: sentTo })}
      </Notice>
      {problemBox}
      <TextField
        id={`${uid}-code`}
        inputMode="numeric"
        autoComplete="one-time-code"
        label={t('codeLabel')}
        error={fieldText(codeForm.formState.errors.code?.message)}
        {...codeForm.register('code')}
      />
      <TextField
        id={`${uid}-name`}
        label={t('codeName')}
        hint={t('codeNameHint')}
        optional={t('optional')}
        autoComplete="name"
        error={fieldText(codeForm.formState.errors.name?.message)}
        {...codeForm.register('name')}
      />
      <Button type="submit" size="lg" disabled={codeForm.formState.isSubmitting || done}>
        {codeForm.formState.isSubmitting || done ? t('codeVerifying') : t('codeVerify')}
      </Button>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={wait > 0}
          onClick={() => void send(sentTo)}
        >
          {t('codeAgain')}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setSentTo(null)}>
          {t('codeChangePhone')}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {wait > 0 ? t('codeWait', { seconds: wait }) : ''}
      </p>
    </form>
  )
}

// --------------------------------------------------------------- register ----

export function RegisterForm({ next }: { next?: string }) {
  const t = useTranslations('Account')
  const locale = useLocale() as Locale
  const fieldText = useFieldText()
  const router = useRouter()
  const uid = useId()
  const account = useAccount()
  const { problem, ref, show, clear } = useProblem()
  const [done, setDone] = useState(false)
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      acceptsMarketing: false,
      whatsappOptIn: false,
    },
  })
  const { register, handleSubmit, formState, control } = form
  const phoneText = useWatch({ control, name: 'phone' })
  if (!account) return <NoKey />
  const phoneGiven = normalisePhone(phoneText).ok

  async function onValid(v: RegisterValues) {
    if (!account) return
    clear()
    const phone = v.phone ? normalisePhone(v.phone) : null
    try {
      const result = await account.session.signIn(
        {
          kind: 'register',
          name: v.name,
          password: v.password,
          ...(v.email ? { email: v.email } : {}),
          ...(phone?.ok ? { phone: phone.e164 } : {}),
          acceptsMarketing: v.acceptsMarketing,
          whatsappOptIn: phone?.ok ? v.whatsappOptIn : false,
          locale,
        },
        next,
      )
      setDone(true)
      router.replace(result.next)
    } catch (error) {
      show(error)
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onValid)(e)}
      noValidate
      className="mt-6 grid max-w-md gap-4"
    >
      <div ref={ref} tabIndex={-1} role="alert" className="empty:hidden">
        {problem ? <Notice tone="error">{problem}</Notice> : null}
      </div>
      <TextField
        id={`${uid}-name`}
        label={t('name')}
        autoComplete="name"
        error={fieldText(formState.errors.name?.message)}
        {...register('name')}
      />
      <TextField
        id={`${uid}-email`}
        type="email"
        inputMode="email"
        label={t('email')}
        autoComplete="email"
        error={fieldText(formState.errors.email?.message)}
        {...register('email')}
      />
      <TextField
        id={`${uid}-phone`}
        type="tel"
        inputMode="tel"
        label={t('phone')}
        optional={t('optional')}
        placeholder="01XXXXXXXXX"
        autoComplete="tel"
        error={fieldText(formState.errors.phone?.message)}
        {...register('phone')}
      />
      <TextField
        id={`${uid}-pw`}
        type="password"
        label={t('newPassword')}
        hint={t('passwordHint')}
        autoComplete="new-password"
        error={fieldText(formState.errors.password?.message)}
        {...register('password')}
      />
      <CheckField {...register('acceptsMarketing')}>{t('marketing')}</CheckField>
      <CheckField disabled={!phoneGiven} {...register('whatsappOptIn')}>
        {t('whatsapp')}
      </CheckField>
      <p className="text-sm text-muted-foreground">{t('cartKept')}</p>
      <Button type="submit" size="lg" disabled={formState.isSubmitting || done}>
        {formState.isSubmitting || done ? t('registering') : t('registerSubmit')}
      </Button>
      <p>
        {t('haveAccount')}{' '}
        <Link
          href={next ? `/account/login?next=${encodeURIComponent(next)}` : '/account/login'}
          className={textLink}
        >
          {t('loginSubmit')}
        </Link>
      </p>
    </form>
  )
}

// ---------------------------------------------------- forgot / reset / verify ----

export function ForgotForm() {
  const t = useTranslations('Account')
  const locale = useLocale() as Locale
  const fieldText = useFieldText()
  const uid = useId()
  const account = useAccount()
  const { problem, ref, show, clear } = useProblem()
  const [sent, setSent] = useState(false)
  const form = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } })
  if (!account) return <NoKey />

  async function onValid(v: { email: string }) {
    clear()
    try {
      // The email's link comes back to our own reset page; without an allowed origin it carries a code instead.
      await account?.authApi.forgotPassword(
        v.email,
        `${window.location.origin}/${locale}/account/reset`,
      )
      setSent(true)
    } catch (error) {
      show(error)
    }
  }
  if (sent) {
    return (
      <div className="mt-6 grid max-w-md gap-4">
        <Notice tone="ok" role="status">
          {t('forgotDone')}
        </Notice>
        <Link href="/account/reset" className={textLink}>
          {t('resetTokenLabel')}
        </Link>
        <Link href="/account/login" className={textLink}>
          {t('backToLogin')}
        </Link>
      </div>
    )
  }
  return (
    <form
      onSubmit={(e) => void form.handleSubmit(onValid)(e)}
      noValidate
      className="mt-6 grid max-w-md gap-4"
    >
      <div ref={ref} tabIndex={-1} role="alert" className="empty:hidden">
        {problem ? <Notice tone="error">{problem}</Notice> : null}
      </div>
      <TextField
        id={`${uid}-email`}
        type="email"
        inputMode="email"
        label={t('email')}
        autoComplete="email"
        error={fieldText(form.formState.errors.email?.message)}
        {...form.register('email')}
      />
      <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? t('forgotSending') : t('forgotSubmit')}
      </Button>
      <Link href="/account/login" className={textLink}>
        {t('backToLogin')}
      </Link>
    </form>
  )
}

/** The token comes from `?token=` when the email had a link, else the shopper pastes the code. */
export function ResetForm({ token }: { token?: string }) {
  const t = useTranslations('Account')
  const fieldText = useFieldText()
  const uid = useId()
  const account = useAccount()
  const { problem, ref, show, clear } = useProblem()
  const [done, setDone] = useState(false)
  const form = useForm({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: token ?? '', password: '' },
  })
  const router = useRouter()
  const [fromLink] = useState(Boolean(token))
  // The code is in the form now; take it out of the address bar and the history.
  useEffect(() => {
    if (token) router.replace('/account/reset')
  }, [token, router])
  if (!account) return <NoKey />

  async function onValid(v: { token: string; password: string }) {
    clear()
    try {
      await account?.authApi.resetPassword(v.token, v.password)
      setDone(true)
    } catch (error) {
      show(error)
    }
  }
  if (done) {
    return (
      <div className="mt-6 grid max-w-md gap-4">
        <Notice tone="ok" role="status">
          {t('resetDone')}
        </Notice>
        <Link href="/account/login" className={`${buttonVariants({ size: 'lg' })} no-underline`}>
          {t('loginSubmit')}
        </Link>
      </div>
    )
  }
  return (
    <form
      onSubmit={(e) => void form.handleSubmit(onValid)(e)}
      noValidate
      className="mt-6 grid max-w-md gap-4"
    >
      <div ref={ref} tabIndex={-1} role="alert" className="empty:hidden">
        {problem ? <Notice tone="error">{problem}</Notice> : null}
      </div>
      {fromLink && !problem ? (
        <input type="hidden" {...form.register('token')} />
      ) : (
        <TextField
          id={`${uid}-token`}
          label={t('resetTokenLabel')}
          hint={t('resetTokenHint')}
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          error={fieldText(form.formState.errors.token?.message)}
          {...form.register('token')}
        />
      )}
      <TextField
        id={`${uid}-pw`}
        type="password"
        label={t('newPassword')}
        hint={t('passwordHint')}
        autoComplete="new-password"
        error={fieldText(form.formState.errors.password?.message)}
        {...form.register('password')}
      />
      <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? t('resetting') : t('resetSubmit')}
      </Button>
      <Link href="/account/forgot" className={textLink}>
        {t('forgotLink')}
      </Link>
    </form>
  )
}

export function VerifyEmailForm({ token }: { token?: string }) {
  const t = useTranslations('Account')
  const fieldText = useFieldText()
  const uid = useId()
  const account = useAccount()
  const { problem, ref, show, clear } = useProblem()
  const [state, setState] = useState<'idle' | 'checking' | 'done'>(token ? 'checking' : 'idle')
  const form = useForm({ resolver: zodResolver(verifySchema), defaultValues: { token: '' } })
  const router = useRouter()
  const started = useRef(false)

  async function check(value: string) {
    clear()
    setState('checking')
    try {
      await account?.authApi.verifyEmail(value)
      setState('done')
      // The shopper's profile now has a verified email: ask again next time.
      void account?.queryClient.invalidateQueries({ queryKey: ['account', 'me'] })
    } catch (error) {
      show(error)
      setState('idle')
    }
  }

  // A link from the email verifies by itself (a POST, never a GET with a side effect), once.
  useEffect(() => {
    if (!token || !account || started.current) return
    started.current = true
    router.replace('/account/verify-email')
    void check(token)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, account])
  if (!account) return <NoKey />

  if (state === 'done') {
    return (
      <div className="mt-6 grid max-w-md gap-4">
        <Notice tone="ok" role="status">
          {t('verifyDone')}
        </Notice>
        <Link href="/account" className={`${buttonVariants({ size: 'lg' })} no-underline`}>
          {t('verifyDoneLink')}
        </Link>
      </div>
    )
  }
  return (
    <div className="mt-6 grid max-w-md gap-4">
      {state === 'checking' ? (
        <p role="status" aria-busy="true" className="text-muted-foreground">
          {t('verifyChecking')}
        </p>
      ) : null}
      <div ref={ref} tabIndex={-1} role="alert" className="empty:hidden">
        {problem ? <Notice tone="error">{problem}</Notice> : null}
      </div>
      <form
        onSubmit={(e) => void form.handleSubmit((v) => check(v.token))(e)}
        noValidate
        className="grid gap-4"
      >
        <TextField
          id={`${uid}-token`}
          label={t('verifyCode')}
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          error={fieldText(form.formState.errors.token?.message)}
          {...form.register('token')}
        />
        <Button type="submit" size="lg" disabled={state === 'checking'}>
          {state === 'checking' ? t('verifying') : t('verifySubmit')}
        </Button>
      </form>
    </div>
  )
}
