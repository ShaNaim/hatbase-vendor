import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const inputClass =
  'mt-1 block min-h-11 w-full rounded-md border-2 border-border bg-background px-3 py-2 text-foreground aria-[invalid=true]:border-destructive'
export const legendClass = 'mb-2 text-xl font-bold'

type FieldProps = {
  id: string
  label: ReactNode
  error?: string | undefined
  hint?: ReactNode
  /** The word for "optional", shown in brackets after the label. */
  optional?: string
} & Omit<ComponentProps<'input'>, 'id'>

/** A labelled text input with its hint and error wired up for screen readers. */
export function TextField({ id, label, error, hint, optional, className, ...input }: FieldProps) {
  const describedBy = [hint ? `${id}-h` : null, error ? `${id}-e` : null].filter(Boolean).join(' ')
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label}
        {optional ? <span className="font-normal text-muted-foreground"> ({optional})</span> : null}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...input}
        className={cn(inputClass, className)}
      />
      {hint ? (
        <p id={`${id}-h`} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-e`} className="mt-1 font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function CheckField({
  children,
  disabled,
  ...input
}: { children: ReactNode } & Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <label className={cn('flex min-h-11 items-start gap-3', disabled && 'opacity-60')}>
      <input
        type="checkbox"
        disabled={disabled}
        {...input}
        className="mt-1 size-5 accent-[var(--color-accent)]"
      />
      <span>{children}</span>
    </label>
  )
}

/** An inline problem or notice. Put it inside a `role="alert"` or `role="status"` region (or give it a role). */
export function Notice({
  tone,
  children,
  className,
  ...rest
}: { tone: 'error' | 'ok'; children: ReactNode } & ComponentProps<'div'>) {
  return (
    <div
      {...rest}
      className={cn(
        'rounded-lg border-2 p-3 font-semibold',
        tone === 'error' ? 'border-destructive text-destructive' : 'border-accent',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** A text link that is still 44px tall (every target on a phone is). */
export const textLink = 'inline-flex min-h-11 items-center font-semibold underline'
