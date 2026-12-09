'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  codeSchema,
  RECIPIENT_LIMIT,
  recipientSchema,
  toCodeBody,
  toRecipientBody,
  type RecipientValues,
} from '@/features/admin/settings-recipients'
import { useTestRecipients } from '@/features/admin/settings-queries'
import type { TestRecipient } from '@/features/admin/types'
import { formatDateTime } from '@/lib/format'
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  ErrorPanel,
  Field,
  Loading,
  Notice,
  Select,
  TextInput,
} from '../ui'

export function TestRecipientsView() {
  const { can } = usePermissions()
  const writable = can('notifications:write')
  const query = useTestRecipients()
  const [removing, setRemoving] = useState<TestRecipient | null>(null)
  const remove = useStaffMutation({
    mutationFn: (r: TestRecipient) => staff.delete(`notifications/test-recipients/${r.id}`),
    success: 'Test recipient removed.',
    invalidate: [['settings', 'test-recipients']],
    onSuccess: () => setRemoving(null),
    onError: () => setRemoving(null),
  })
  return (
    <div className="space-y-6">
      <p className="max-w-2xl">
        In test mode, customers only get messages at these addresses once they are verified. Anyone
        else is skipped, so a practice order never emails a stranger.
      </p>
      {query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading text="Loading the test recipients…" />
      ) : query.data.length === 0 ? (
        <EmptyState title="No test recipients yet" />
      ) : (
        <ul className="divide-y divide-border rounded-md border-2 border-border">
          {query.data.map((r) => (
            <li key={r.id} data-testid="recipient" className="space-y-2 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 break-all font-semibold">
                  {r.address}{' '}
                  <span className="font-normal text-muted-foreground">
                    ({r.channel === 'email' ? 'email' : 'WhatsApp'})
                  </span>
                </span>
                <Badge tone={r.verified ? 'good' : 'warn'}>
                  {r.verified
                    ? `Verified ${r.verifiedAt ? formatDateTime(r.verifiedAt, 'en') : ''}`
                    : 'Not verified'}
                </Badge>
                {writable ? (
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Remove ${r.address}`}
                    onClick={() => setRemoving(r)}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
              {!r.verified && writable ? <VerifyForm recipient={r} /> : null}
            </li>
          ))}
        </ul>
      )}
      {writable ? (
        <AddForm full={(query.data?.length ?? 0) >= RECIPIENT_LIMIT} />
      ) : (
        <Notice>Your role can see test recipients but not change them.</Notice>
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this test recipient?"
        description={`${removing?.address ?? ''} will no longer get test messages.`}
        confirmLabel="Remove recipient"
        busy={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </div>
  )
}

function AddForm({ full }: { full: boolean }) {
  const form = useForm<RecipientValues>({
    resolver: zodResolver(recipientSchema),
    defaultValues: { channel: 'email', address: '' },
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, reset, control } = form
  const channel = useWatch({ control, name: 'channel' })
  const add = useStaffMutation({
    mutationFn: (v: RecipientValues) =>
      staff.post<{ data: TestRecipient }>('notifications/test-recipients', toRecipientBody(v)),
    success: (d) => `A code was sent to ${d.data.address}. Enter it below to verify.`,
    invalidate: [['settings', 'test-recipients']],
    onSuccess: () => reset({ channel: 'email', address: '' }),
  })
  return (
    <form
      noValidate
      aria-label="Add a test recipient"
      onSubmit={handleSubmit((v) => add.mutate(v))}
      className="space-y-4 rounded-md border-2 border-border p-4"
    >
      <h2 className="text-lg font-bold">Add a test recipient</h2>
      <p className="text-sm text-muted-foreground">
        We send a 6-digit code to it. Adding an unverified address again sends a new code (once a
        minute). Up to {RECIPIENT_LIMIT} recipients.
      </p>
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <Field label="Kind">
          {(c) => (
            <Select {...c} {...register('channel')}>
              <option value="email">Email</option>
              <option value="whatsapp">WhatsApp phone</option>
            </Select>
          )}
        </Field>
        <Field
          label={channel === 'email' ? 'Email address' : 'Phone number'}
          required
          hint={channel === 'email' ? undefined : 'Like 01712345678. Saved as +8801712345678.'}
          error={formState.errors.address?.message}
        >
          {(c) => (
            <TextInput {...c} autoComplete="off" spellCheck={false} {...register('address')} />
          )}
        </Field>
      </div>
      {full ? (
        <Notice>You have reached {RECIPIENT_LIMIT} recipients. Remove one to add another.</Notice>
      ) : null}
      <Button type="submit" disabled={add.isPending || full}>
        {add.isPending ? 'Sending the code…' : 'Add and send code'}
      </Button>
    </form>
  )
}

function VerifyForm({ recipient }: { recipient: TestRecipient }) {
  const form = useForm<{ code: string }>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: '' },
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, setError } = form
  const verify = useStaffMutation({
    mutationFn: (v: { code: string }) =>
      staff.post<{ data: TestRecipient }>(
        `notifications/test-recipients/${recipient.id}/verify`,
        toCodeBody(v.code),
      ),
    success: 'Verified.',
    invalidate: [['settings', 'test-recipients']],
    onError: (e) => {
      const code = (e as { code?: string }).code
      if (code === 'CODE_INVALID')
        setError(
          'code',
          { message: 'That code is not right. Check it and try again.' },
          { shouldFocus: true },
        )
      if (code === 'CODE_ATTEMPTS_EXCEEDED')
        setError('code', {
          message: 'Too many wrong codes. Remove this recipient and add it again for a new code.',
        })
    },
  })
  return (
    <form
      noValidate
      aria-label={`Verify ${recipient.address}`}
      onSubmit={handleSubmit((v) => verify.mutate(v))}
      className="flex flex-wrap items-start gap-2"
    >
      <Field
        label={`Code sent to ${recipient.address}`}
        className="min-w-0 flex-1"
        error={formState.errors.code?.message}
      >
        {(c) => (
          <TextInput
            {...c}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            {...register('code')}
          />
        )}
      </Field>
      <Button type="submit" variant="outline" className="mt-7" disabled={verify.isPending}>
        {verify.isPending ? 'Checking…' : 'Verify'}
      </Button>
    </form>
  )
}
