'use client'

import { AlertTriangle, Loader2 } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { describeError, type Problem } from '@/features/admin/errors'
import { cn } from '@/lib/utils'

export const inputClass =
  'block min-h-11 w-full rounded-md border-2 border-border bg-background px-3 py-2 aria-[invalid=true]:border-destructive disabled:opacity-60'

export function PageHeader({
  title,
  children,
  description,
}: {
  title: string
  description?: string
  /** Buttons for the page: they sit beside the title and wrap on a phone. */
  children?: React.ReactNode
}) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{title}</h1>
        {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
      </div>
      <div className="stitch mt-3 w-24" aria-hidden="true" />
      {description ? <p className="mt-4 max-w-2xl text-muted-foreground">{description}</p> : null}
    </header>
  )
}

type FieldProps = {
  label: string
  /** Shown under the box and linked to it. */
  hint?: string
  error?: string | undefined
  required?: boolean
  className?: string
  children: (control: {
    id: string
    'aria-invalid': boolean
    'aria-describedby': string | undefined
    'aria-required': boolean | undefined
  }) => React.ReactNode
}

/** A label, the control, a hint and an error, all tied together for screen readers. */
export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const described = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')
  return (
    <div className={className}>
      <label htmlFor={id} className="font-semibold">
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <div className="mt-1">
        {children({
          id,
          'aria-invalid': !!error,
          'aria-describedby': described || undefined,
          'aria-required': required || undefined,
        })}
      </div>
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1 text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function TextInput({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn(inputClass, className)} {...props} />
}

export function TextArea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn(inputClass, 'min-h-28', className)} {...props} />
}

export function Select({ className, ...props }: React.ComponentProps<'select'>) {
  return <select className={cn(inputClass, className)} {...props} />
}

/** A check box with a 44 px target: the whole row is the label. */
export function CheckRow({
  label,
  hint,
  ...props
}: React.ComponentProps<'input'> & { label: string; hint?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-[var(--color-accent)]"
        {...props}
      />
      <span>
        <span className="font-semibold">{label}</span>
        {hint ? <span className="block text-sm text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  )
}

export function Loading({ text = 'Loading…' }: { text?: string }) {
  return (
    <p className="flex items-center gap-2 py-6 text-muted-foreground" role="status">
      <Loader2 aria-hidden className="size-5 animate-spin" /> {text}
    </p>
  )
}

/** An API failure for a page or a section: plain words, and a way out. */
export function ErrorPanel({
  error,
  onRetry,
  className,
}: {
  error: unknown
  onRetry?: () => void
  className?: string
}) {
  const problem: Problem = describeError(error)
  return (
    <div role="alert" className={cn('rounded-md border-2 border-destructive p-4', className)}>
      <p className="flex items-start gap-2 font-bold text-destructive">
        <AlertTriangle aria-hidden className="mt-1 size-5 shrink-0" />
        {problem.title}
      </p>
      {problem.body ? <p className="mt-1">{problem.body}</p> : null}
      {problem.kind === 'expired' ? (
        <p className="mt-2">
          <a href="/admin/login?reason=expired">Sign in</a>
        </p>
      ) : onRetry &&
        (problem.kind === 'network' || problem.kind === 'rate' || problem.kind === 'other') ? (
        <Button type="button" variant="outline" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}

/** A quiet note, for something the plan does not include or a person may not do. */
export function Notice({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('rounded-md border-2 border-border bg-surface p-3 text-sm', className)}>
      {children}
    </p>
  )
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-md border-2 border-dashed border-border p-8 text-center">
      <p className="text-lg font-bold">{title}</p>
      {children ? <div className="mt-2 text-muted-foreground">{children}</div> : null}
    </div>
  )
}

const BADGE_TONES = {
  good: 'bg-accent text-accent-foreground',
  warn: 'border-2 border-primary text-primary',
  quiet: 'bg-surface text-foreground',
  bad: 'bg-destructive text-primary-foreground',
} as const

export function Badge({
  tone = 'quiet',
  children,
}: {
  tone?: keyof typeof BADGE_TONES
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold',
        BADGE_TONES[tone],
      )}
    >
      {children}
    </span>
  )
}

/** A modal that traps focus, closes on Escape and returns focus to what opened it. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/50" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-40 max-h-[90vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border-2 border-border bg-background p-5 shadow-xl"
          aria-describedby={description ? undefined : undefined}
        >
          <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
          {description ? (
            <Dialog.Description className="mt-1 text-muted-foreground">
              {description}
            </Dialog.Description>
          ) : null}
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** "Are you sure?" for deletes. The destructive button says what it does. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  busy,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel: string
  busy?: boolean
  onConfirm: () => void
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          Keep it
        </Button>
        <Button
          type="button"
          className="bg-destructive hover:bg-destructive/90"
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}

/** "Load more" for cursor pages: says how many are shown and whether more exist. */
export function LoadMore({
  shown,
  hasMore,
  loading,
  onMore,
  noun,
}: {
  shown: number
  hasMore: boolean
  loading: boolean
  onMore: () => void
  noun: string
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3" aria-live="polite">
      <p className="text-sm text-muted-foreground">
        Showing {shown} {noun}
        {hasMore ? '' : ' (all)'}
      </p>
      {hasMore ? (
        <Button type="button" variant="outline" disabled={loading} onClick={onMore}>
          {loading ? 'Loading…' : 'Load more'}
        </Button>
      ) : null}
    </div>
  )
}
