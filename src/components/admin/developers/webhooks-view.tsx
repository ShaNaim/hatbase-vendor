'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useWebhook, useWebhookEvents, useWebhooks } from '@/features/admin/developer-queries'
import {
  emptyWebhook,
  looksLocal,
  receiverUrl,
  splitSecret,
  toWebhookCreateBody,
  toWebhookPatchBody,
  webhookEnvLine,
  webhookSchema,
  webhookValues,
  WEBHOOK_STATUS,
  type WebhookValues,
} from '@/features/admin/developers'
import { usePermissions, useStaffMutation } from '@/features/admin/hooks'
import type { Delivery, Webhook, WebhookCreated, WebhookEvent } from '@/features/admin/types'
import { publicEnv } from '@/lib/env/public'
import {
  Badge,
  CheckRow,
  ConfirmDialog,
  EmptyState,
  ErrorPanel,
  Field,
  Loading,
  Modal,
  Notice,
  TextArea,
  TextInput,
} from '../ui'
import { SecretDialog } from './secret-dialog'
import { DeliveryLog } from './deliveries'

/** Why a local address cannot be used, and what to do instead. */
export function LocalDeliveryNote() {
  return (
    <Notice>
      <span className="font-semibold">Developing on your own computer?</span> Haatbase refuses local
      and private addresses (<code>localhost</code>, <code>127.0.0.1</code>,{' '}
      <code>192.168.x.x</code>
      ), so a dev server cannot receive real deliveries. Test the receiver with{' '}
      <code>pnpm webhook:send product.updated &lt;slug&gt;</code>, which signs a sample event with
      your <code>HAATBASE_WEBHOOK_SECRET</code> and posts it to this site.
    </Notice>
  )
}

export function WebhooksView() {
  const { can } = usePermissions()
  const writable = can('webhooks:write')
  const list = useWebhooks()
  const [creating, setCreating] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const [createdName, setCreatedName] = useState('')
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-muted-foreground">
          Endpoints that Haatbase sends signed events to. To keep this storefront fresh, create one
          for <code className="break-all">{receiverUrl(publicEnv.siteUrl)}</code> once the site is
          deployed.
        </p>
        {writable ? (
          <Button type="button" onClick={() => setCreating(true)}>
            <Plus aria-hidden /> New endpoint
          </Button>
        ) : null}
      </div>
      <LocalDeliveryNote />
      {!writable ? <Notice>Your role can see webhooks but not change them.</Notice> : null}
      {list.isError ? (
        <ErrorPanel error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading text="Loading endpoints…" />
      ) : list.data.length === 0 ? (
        <EmptyState title="No endpoints yet" />
      ) : (
        <ul className="space-y-4">
          {list.data.map((w) => (
            <li key={w.id} data-testid="webhook" className="rounded-md border-2 border-border p-4">
              <WebhookCard webhook={w} writable={writable} link />
            </li>
          ))}
        </ul>
      )}
      <Modal open={creating} onOpenChange={(o) => !o && setCreating(false)} title="New endpoint">
        {creating ? (
          <WebhookForm
            onDone={() => setCreating(false)}
            onSecret={(secret, name) => {
              setCreatedName(name)
              setShown(secret)
            }}
          />
        ) : null}
      </Modal>
      <WebhookSecretDialog
        secret={shown}
        title={`${createdName || 'The endpoint'} was created`}
        onDone={() => setShown(null)}
      />
    </div>
  )
}

function WebhookSecretDialog({
  secret,
  title,
  onDone,
}: {
  secret: string | null
  title: string
  onDone: () => void
}) {
  return (
    <SecretDialog
      secret={secret}
      title={title}
      label="Signing secret"
      envLine={webhookEnvLine('{secret}')}
      onDone={onDone}
    >
      <p>
        Put it in the environment of the site that receives the events, as{' '}
        <code>HAATBASE_WEBHOOK_SECRET</code>, and restart it. Haatbase signs every delivery with it;
        the receiver at <code>/api/webhooks/haatbase</code> refuses anything else.
      </p>
    </SecretDialog>
  )
}

export function WebhookCard({
  webhook: w,
  writable,
  link,
  afterDelete,
}: {
  webhook: Webhook
  writable: boolean
  /** Link the URL to the delivery log (the list does; the log page itself does not). */
  link?: boolean
  afterDelete?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [rotating, setRotating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const status = WEBHOOK_STATUS[w.status]
  const refresh = [['developers', 'webhooks']] as const
  const ping = useStaffMutation({
    mutationFn: async () => (await staff.post<{ data: Delivery }>(`webhooks/${w.id}/test`)).data,
    success: 'A test ping was queued. Its result appears in the delivery log.',
    invalidate: refresh,
  })
  const rotate = useStaffMutation({
    mutationFn: async () => {
      const res = await staff.post<{ data: WebhookCreated }>(`webhooks/${w.id}/rotate-secret`)
      const { secret, rest } = splitSecret(res.data, 'secret')
      setShown(secret)
      return rest
    },
    success: 'The signing secret was rotated. The old one no longer works.',
    invalidate: refresh,
    onSuccess: () => setRotating(false),
    onError: () => setRotating(false),
  })
  const remove = useStaffMutation({
    mutationFn: () => staff.delete(`webhooks/${w.id}`),
    success: 'The endpoint and its delivery log were deleted.',
    invalidate: refresh,
    onSuccess: () => {
      setDeleting(false)
      afterDelete?.()
    },
    onError: () => setDeleting(false),
  })
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {link ? (
          <Link href={`/admin/developers/webhooks/${w.id}`} className="break-all font-bold">
            {w.url}
          </Link>
        ) : (
          <span className="break-all font-bold">{w.url}</span>
        )}
        <Badge tone={status.tone}>{status.word}</Badge>
      </div>
      {w.description ? <p className="mt-1">{w.description}</p> : null}
      <p className="mt-2 text-sm">
        <span className="font-semibold">Events:</span> {w.events.join(', ')}
      </p>
      {w.consecutiveFailures > 0 ? (
        <p className="mt-1 text-sm font-semibold">
          {w.consecutiveFailures} failed {w.consecutiveFailures === 1 ? 'delivery' : 'deliveries'}{' '}
          in a row.
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {link ? (
          <Link
            href={`/admin/developers/webhooks/${w.id}`}
            className="inline-flex min-h-11 items-center rounded-md border-2 border-border px-4 font-semibold no-underline"
          >
            Delivery log
          </Link>
        ) : null}
        {writable ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={ping.isPending || w.status !== 'enabled'}
              onClick={() => ping.mutate()}
            >
              {ping.isPending ? 'Sending…' : 'Send test ping'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button type="button" variant="outline" onClick={() => setRotating(true)}>
              Rotate secret
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDeleting(true)}>
              Delete
            </Button>
          </>
        ) : null}
      </div>
      <Modal open={editing} onOpenChange={(o) => !o && setEditing(false)} title="Edit endpoint">
        {editing ? <WebhookForm webhook={w} onDone={() => setEditing(false)} /> : null}
      </Modal>
      <ConfirmDialog
        open={rotating}
        onOpenChange={(o) => !o && setRotating(false)}
        title="Rotate the signing secret?"
        description="The old secret stops working at once, so deliveries are refused by a receiver that still has it until you put the new secret in its environment."
        confirmLabel="Rotate the secret"
        busy={rotate.isPending}
        onConfirm={() => rotate.mutate()}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={(o) => !o && setDeleting(false)}
        title="Delete this endpoint?"
        description="Events stop being sent to it and its delivery log is deleted. This cannot be undone."
        confirmLabel="Delete the endpoint"
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
      <WebhookSecretDialog
        secret={shown}
        title="The signing secret was rotated"
        onDone={() => setShown(null)}
      />
    </div>
  )
}

function WebhookForm({
  webhook,
  onDone,
  onSecret,
}: {
  webhook?: Webhook
  onDone: () => void
  onSecret?: (secret: string, name: string) => void
}) {
  const events = useWebhookEvents()
  const form = useForm<WebhookValues>({
    resolver: zodResolver(webhookSchema),
    defaultValues: webhook ? webhookValues(webhook) : emptyWebhook,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control } = form
  const { errors } = formState
  const url = useWatch({ control, name: 'url' })
  const save = useStaffMutation({
    mutationFn: async (v: WebhookValues) => {
      if (webhook) {
        const body = toWebhookPatchBody(webhook, v)
        if (!body) return null
        return (await staff.patch<{ data: Webhook }>(`webhooks/${webhook.id}`, body)).data
      }
      const res = await staff.post<{ data: WebhookCreated }>('webhooks', toWebhookCreateBody(v))
      const { secret, rest } = splitSecret(res.data, 'secret')
      onSecret?.(secret, rest.url)
      return rest
    },
    success: webhook ? 'The endpoint was saved.' : 'The endpoint was created.',
    invalidate: [['developers', 'webhooks'], ['onboarding']],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label={webhook ? 'Edit endpoint' : 'New endpoint'}
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
    >
      <Field
        label="Address"
        required
        hint="A public https address that accepts POST requests. (http is accepted only outside production.)"
        error={errors.url?.message}
      >
        {(c) => (
          <TextInput {...c} type="url" inputMode="url" autoComplete="off" {...register('url')} />
        )}
      </Field>
      {looksLocal(url) ? (
        <Notice role="alert" className="border-destructive">
          That looks like a local or private address. Haatbase refuses these, so it will not be
          accepted. Use a public address, or test locally with <code>pnpm webhook:send</code>.
        </Notice>
      ) : null}
      <Field label="Description" hint="Optional." error={errors.description?.message}>
        {(c) => <TextArea {...c} rows={2} {...register('description')} />}
      </Field>
      <Controller
        control={control}
        name="events"
        render={({ field }) => (
          <EventPicker
            events={events.data ?? []}
            loading={events.isPending}
            value={field.value}
            onChange={field.onChange}
            error={errors.events?.message}
          />
        )}
      />
      {webhook ? (
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <CheckRow
              label="Send events to this endpoint"
              hint={
                webhook.status === 'auto_disabled'
                  ? 'It was switched off after repeated failures. Ticking this and saving switches it back on.'
                  : 'Untick to pause it. Waiting deliveries are skipped while it is off.'
              }
              checked={field.value}
              onChange={(e) => field.onChange(e.target.checked)}
            />
          )}
        />
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : webhook ? 'Save' : 'Create endpoint'}
        </Button>
      </div>
    </form>
  )
}

function EventPicker({
  events,
  loading,
  value,
  onChange,
  error,
}: {
  events: WebhookEvent[]
  loading: boolean
  value: string[]
  onChange: (v: string[]) => void
  error?: string | undefined
}) {
  // `ping` is only sent by the test button, so it is not a choice.
  const choices = events.filter((e) => e.type !== 'ping')
  return (
    <fieldset
      className="rounded-md border-2 border-border p-3"
      aria-describedby={error ? 'events-err' : undefined}
    >
      <legend className="px-1 font-semibold">Events</legend>
      {loading ? <Loading text="Loading events…" /> : null}
      <ul className="divide-y divide-border">
        {choices.map((e) => (
          <li key={e.type}>
            <CheckRow
              label={e.type}
              hint={e.description}
              checked={value.includes(e.type)}
              onChange={(ev) =>
                onChange(ev.target.checked ? [...value, e.type] : value.filter((t) => t !== e.type))
              }
            />
          </li>
        ))}
      </ul>
      {error ? (
        <p id="events-err" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

/** One endpoint with its delivery log: the page behind "Delivery log". */
export function WebhookDetailView({ id }: { id: string }) {
  const { can } = usePermissions()
  const router = useRouter()
  const webhook = useWebhook(id)
  if (webhook.isError)
    return <ErrorPanel error={webhook.error} onRetry={() => void webhook.refetch()} />
  if (webhook.isPending) return <Loading />
  return (
    <div className="space-y-8">
      <p>
        <Link href="/admin/developers/webhooks">Back to endpoints</Link>
      </p>
      <div className="rounded-md border-2 border-border p-4">
        <WebhookCard
          webhook={webhook.data}
          writable={can('webhooks:write')}
          afterDelete={() => router.push('/admin/developers/webhooks')}
        />
      </div>
      <DeliveryLog endpointId={id} writable={can('webhooks:write')} />
    </div>
  )
}
