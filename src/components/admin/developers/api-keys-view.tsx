'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Copy, Eye, EyeOff, Plus } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useApiKeys } from '@/features/admin/developer-queries'
import {
  describeScopes,
  emptyKey,
  isSiteKey,
  keyCreateSchema,
  keyEditSchema,
  keyEditValues,
  KEY_STATUS,
  splitSecret,
  toKeyCreateBody,
  toKeyPatchBody,
  type KeyCreateValues,
  type KeyEditValues,
} from '@/features/admin/developers'
import { useMe, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import type { ApiKey, ApiKeyCreated } from '@/features/admin/types'
import { publicEnv } from '@/lib/env/public'
import { canReveal, envSnippet, maskKey } from '@/lib/api-keys'
import { formatDateTime } from '@/lib/format'
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  ErrorPanel,
  Field,
  Loading,
  Modal,
  Notice,
  Select,
  TextArea,
  TextInput,
} from '../ui'
import { PermissionPicker } from '../settings/roles-settings'
import { SecretDialog } from './secret-dialog'

type Shown = { title: string; label: string; secret: string; envName: string; siteKey: boolean }

export function ApiKeysView() {
  const { can } = usePermissions()
  const writable = can('api_keys:write')
  const keys = useApiKeys()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<ApiKey | null>(null)
  const [rotating, setRotating] = useState<ApiKey | null>(null)
  const [revoking, setRevoking] = useState<ApiKey | null>(null)
  // The one place a new secret lives: this state, until "I have saved it".
  const [shown, setShown] = useState<Shown | null>(null)

  const revoke = useStaffMutation({
    mutationFn: (k: ApiKey) => staff.post<{ data: ApiKey }>(`api-keys/${k.id}/revoke`),
    success: (_d, k) => `${k.name} was revoked.`,
    invalidate: [['developers', 'keys']],
    onSuccess: () => setRevoking(null),
    onError: () => setRevoking(null),
  })

  const rows = keys.data ?? []
  const activePublishable = rows.filter(
    (k) => k.type === 'publishable' && k.env === 'test' && k.status === 'active',
  )
  // For the `.env` snippet: the key this site runs on when it is listed, else any active one.
  const publishableTest =
    activePublishable.find((k) => isSiteKey(k, publicEnv.publishableKey)) ?? activePublishable[0]
  // The keys in use come first (this site's key at the top); revoked ones, which cannot be
  // deleted and pile up, are folded away below them.
  const groups = (['test', 'live'] as const).map((env) => {
    const mine = rows.filter((k) => k.env === env)
    return {
      env,
      keys: mine
        .filter((k) => k.status !== 'revoked')
        .sort(
          (a, b) =>
            Number(isSiteKey(b, publicEnv.publishableKey)) -
            Number(isSiteKey(a, publicEnv.publishableKey)),
        ),
      revoked: mine.filter((k) => k.status === 'revoked'),
    }
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-muted-foreground">
          Publishable keys go in a browser; secret keys stay on a server. A secret you create or
          rotate is shown once.
        </p>
        {writable ? (
          <Button type="button" onClick={() => setCreating(true)}>
            <Plus aria-hidden /> New key
          </Button>
        ) : null}
      </div>
      {!writable ? <Notice>Your role can see the keys but not change them.</Notice> : null}

      {keys.isError ? (
        <ErrorPanel error={keys.error} onRetry={() => void keys.refetch()} />
      ) : keys.isPending ? (
        <Loading text="Loading keys…" />
      ) : (
        groups.map(({ env, keys: list, revoked }) => {
          const row = (k: (typeof list)[number]) => (
            <KeyRow
              key={k.id}
              apiKey={k}
              writable={writable}
              publishableKey={publishableTest?.key}
              onEdit={() => setEditing(k)}
              onRotate={() => setRotating(k)}
              onRevoke={() => setRevoking(k)}
            />
          )
          return (
            <section key={env} aria-labelledby={`keys-${env}`}>
              <h2 id={`keys-${env}`} className="text-xl font-bold">
                {env === 'test' ? 'Test keys' : 'Live keys'}
              </h2>
              {list.length === 0 ? (
                <p className="mt-2 text-muted-foreground">
                  {env === 'live'
                    ? 'No live keys yet. Live mode must be approved first.'
                    : 'No keys in use.'}
                </p>
              ) : (
                <ul className="mt-3 space-y-4">{list.map(row)}</ul>
              )}
              {revoked.length > 0 ? (
                <details className="mt-4">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">
                    Revoked keys ({revoked.length})
                  </summary>
                  <ul className="mt-3 space-y-4">{revoked.map(row)}</ul>
                </details>
              ) : null}
            </section>
          )
        })
      )}
      {keys.data && rows.length === 0 ? <EmptyState title="No keys yet" /> : null}

      <Modal open={creating} onOpenChange={(o) => !o && setCreating(false)} title="New API key">
        {creating ? (
          <CreateKeyForm onDone={() => setCreating(false)} onSecret={(s) => setShown(s)} />
        ) : null}
      </Modal>
      <Modal
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={`Edit ${editing?.name ?? 'key'}`}
      >
        {editing ? <EditKeyForm apiKey={editing} onDone={() => setEditing(null)} /> : null}
      </Modal>
      <Modal
        open={!!rotating}
        onOpenChange={(o) => !o && setRotating(null)}
        title={`Rotate ${rotating?.name ?? 'key'}`}
      >
        {rotating ? (
          <RotateKeyForm
            apiKey={rotating}
            onDone={() => setRotating(null)}
            onSecret={(s) => setShown(s)}
          />
        ) : null}
      </Modal>
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke ${revoking?.name ?? 'this key'}?`}
        description={
          revoking && isSiteKey(revoking, publicEnv.publishableKey)
            ? 'This site runs on this key. Once it is revoked the storefront stops loading products until you put a new key in NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY. The key stops working at once.'
            : 'The key stops working at once, and anything that uses it is refused. This cannot be undone.'
        }
        confirmLabel="Revoke the key"
        busy={revoke.isPending}
        onConfirm={() => revoking && revoke.mutate(revoking)}
      />
      <SecretDialog
        secret={shown?.secret ?? null}
        title={shown?.title ?? ''}
        label={shown?.label ?? 'Key'}
        envLine={shown ? `${shown.envName}={secret}` : undefined}
        onDone={() => setShown(null)}
      >
        {shown?.siteKey ? (
          <p className="font-semibold">
            This site runs on the key you rotated. Put the new key in .env.local as
            NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY and rebuild before the old one expires.
          </p>
        ) : (
          <p>Use it in your server or app. The panel shows only the first characters after this.</p>
        )}
      </SecretDialog>
    </div>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      className="min-h-11"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span>{copied ? 'Copied' : label}</span>
    </Button>
  )
}

function KeyRow({
  apiKey: k,
  writable,
  publishableKey,
  onEdit,
  onRotate,
  onRevoke,
}: {
  apiKey: ApiKey
  writable: boolean
  publishableKey: string | undefined
  onEdit: () => void
  onRotate: () => void
  onRevoke: () => void
}) {
  // A revealed test secret lives in this row's state only: never in storage, a URL or the HTML.
  const [revealed, setRevealed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const status = KEY_STATUS[k.status]
  const site = isSiteKey(k, publicEnv.publishableKey)

  async function reveal() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/admin/api/api-keys/${k.id}/reveal`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      const body = (await res.json().catch(() => null)) as {
        data?: { key: string }
        error?: { message?: string }
      } | null
      if (res.ok && body?.data?.key) setRevealed(body.data.key)
      else
        setError(
          res.status === 403
            ? 'You do not have permission to reveal keys.'
            : (body?.error?.message ?? 'Could not reveal the key.'),
        )
    } catch {
      setError('Could not reach the server.')
    }
    setBusy(false)
  }

  return (
    <li className="rounded-md border-2 border-border p-4" data-testid="api-key">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-bold">{k.name}</span>
        <Badge>{k.type === 'publishable' ? 'Publishable' : 'Secret'}</Badge>
        <Badge>{k.env === 'live' ? 'Live' : 'Test'}</Badge>
        <Badge tone={status.tone}>{status.word}</Badge>
        {site ? <Badge tone="warn">This site runs on this key</Badge> : null}
      </div>
      {k.type === 'publishable' && k.key ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <code className="break-all rounded bg-surface px-2 py-1" data-sensitive="publishable">
            {k.key}
          </code>
          <CopyButton text={k.key} label="Copy" />
        </div>
      ) : (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-3">
            <code className="break-all rounded bg-surface px-2 py-1" data-sensitive="secret">
              {revealed ?? maskKey(k.prefix)}
            </code>
            {canReveal(k) ? (
              revealed ? (
                <Button type="button" variant="outline" onClick={() => setRevealed(null)}>
                  <EyeOff aria-hidden /> Hide
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void reveal()}
                >
                  <Eye aria-hidden /> {busy ? 'Revealing…' : 'Reveal'}
                </Button>
              )
            ) : null}
          </div>
          {!canReveal(k) && k.type === 'secret' ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {k.env === 'live'
                ? 'A live secret key is shown once, when it is created.'
                : 'This key cannot be revealed.'}
            </p>
          ) : null}
          {revealed ? (
            <div className="mt-3 space-y-2">
              <p className="text-sm text-muted-foreground">
                Keep this secret. It is shown only here, until you hide it or leave the page.
              </p>
              <CopyButton
                text={envSnippet({ secretKey: revealed, publishableKey })}
                label="Copy as .env.local lines"
              />
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="mt-2 font-semibold text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      )}
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold text-muted-foreground">
            {k.type === 'publishable' ? 'Allowed origins' : 'Permissions'}
          </dt>
          <dd className="break-words">{describeScopes(k)}</dd>
        </div>
        <div>
          <dt className="font-semibold text-muted-foreground">Last used</dt>
          <dd>{k.lastUsedAt ? formatDateTime(k.lastUsedAt, 'en') : 'Never'}</dd>
        </div>
        {k.expiresAt ? (
          <div>
            <dt className="font-semibold text-muted-foreground">Stops working</dt>
            <dd>{formatDateTime(k.expiresAt, 'en')}</dd>
          </div>
        ) : null}
        <div>
          <dt className="font-semibold text-muted-foreground">Created</dt>
          <dd>{formatDateTime(k.createdAt, 'en')}</dd>
        </div>
      </dl>
      {writable && k.status !== 'revoked' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="outline" aria-label={`Edit ${k.name}`} onClick={onEdit}>
            Edit
          </Button>
          {k.status === 'active' ? (
            <Button
              type="button"
              variant="outline"
              aria-label={`Rotate ${k.name}`}
              onClick={onRotate}
            >
              Rotate
            </Button>
          ) : null}
          <Button type="button" variant="ghost" aria-label={`Revoke ${k.name}`} onClick={onRevoke}>
            Revoke
          </Button>
        </div>
      ) : null}
    </li>
  )
}

function CreateKeyForm({ onDone, onSecret }: { onDone: () => void; onSecret: (s: Shown) => void }) {
  const me = useMe()
  const liveOk = me.data?.store.liveModeStatus === 'approved'
  const form = useForm<KeyCreateValues>({
    resolver: zodResolver(keyCreateSchema),
    defaultValues: emptyKey,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control } = form
  const { errors } = formState
  const type = useWatch({ control, name: 'type' })
  const create = useStaffMutation({
    mutationFn: async (v: KeyCreateValues) => {
      const res = await staff.post<{ data: ApiKeyCreated }>('api-keys', toKeyCreateBody(v))
      const { secret, rest } = splitSecret(res.data, 'plainKey')
      onSecret({
        title: `${rest.name} was created`,
        label: rest.type === 'secret' ? 'Secret key' : 'Publishable key',
        secret,
        envName:
          rest.type === 'secret' ? 'HAATBASE_SECRET_KEY' : 'NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY',
        siteKey: false,
      })
      return rest
    },
    success: (k) => `${k.name} was created.`,
    invalidate: [['developers', 'keys'], ['onboarding']],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label="New API key"
      onSubmit={handleSubmit((v) => create.mutate(v))}
      className="space-y-4"
    >
      <Field label="Name" required error={errors.name?.message}>
        {(c) => <TextInput {...c} autoComplete="off" {...register('name')} />}
      </Field>
      <Field label="Kind" required>
        {(c) => (
          <Select {...c} {...register('type')}>
            <option value="publishable">Publishable (for a browser)</option>
            <option value="secret">Secret (for a server)</option>
          </Select>
        )}
      </Field>
      <Field
        label="Mode"
        required
        hint={liveOk ? undefined : 'Live keys need live mode to be approved.'}
      >
        {(c) => (
          <Select {...c} {...register('env')}>
            <option value="test">Test</option>
            <option value="live" disabled={!liveOk}>
              Live
            </option>
          </Select>
        )}
      </Field>
      {type === 'publishable' ? (
        <Field
          label="Allowed origins"
          hint="One per line, such as https://shop.example.com or http://localhost:3000. Leave empty to allow any origin."
          error={errors.origins?.message}
        >
          {(c) => <TextArea {...c} rows={3} spellCheck={false} {...register('origins')} />}
        </Field>
      ) : (
        <Controller
          control={control}
          name="scopes"
          render={({ field }) => (
            <PermissionPicker
              value={field.value}
              onChange={field.onChange}
              error={errors.scopes?.message}
            />
          )}
        />
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creating…' : 'Create key'}
        </Button>
      </div>
    </form>
  )
}

function EditKeyForm({ apiKey, onDone }: { apiKey: ApiKey; onDone: () => void }) {
  const form = useForm<KeyEditValues>({
    resolver: zodResolver(keyEditSchema),
    defaultValues: keyEditValues(apiKey),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control } = form
  const { errors } = formState
  const save = useStaffMutation({
    mutationFn: async (body: Record<string, unknown>) =>
      (await staff.patch<{ data: ApiKey }>(`api-keys/${apiKey.id}`, body)).data,
    success: (k) => `${k.name} was saved.`,
    invalidate: [['developers', 'keys']],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label={`Edit ${apiKey.name}`}
      onSubmit={handleSubmit((v) => {
        const body = toKeyPatchBody(apiKey, v)
        if (body) save.mutate(body)
        else onDone()
      })}
      className="space-y-4"
    >
      <Field label="Name" required error={errors.name?.message}>
        {(c) => <TextInput {...c} autoComplete="off" {...register('name')} />}
      </Field>
      {apiKey.type === 'publishable' ? (
        <Field
          label="Allowed origins"
          hint="One per line. Leave empty to allow any origin."
          error={errors.origins?.message}
        >
          {(c) => <TextArea {...c} rows={3} spellCheck={false} {...register('origins')} />}
        </Field>
      ) : (
        <Controller
          control={control}
          name="scopes"
          render={({ field }) => (
            <PermissionPicker
              value={field.value}
              onChange={field.onChange}
              error={errors.scopes?.message}
            />
          )}
        />
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  )
}

function RotateKeyForm({
  apiKey,
  onDone,
  onSecret,
}: {
  apiKey: ApiKey
  onDone: () => void
  onSecret: (s: Shown) => void
}) {
  const [hours, setHours] = useState('24')
  const site = isSiteKey(apiKey, publicEnv.publishableKey)
  const rotate = useStaffMutation({
    mutationFn: async (expiresInHours: number) => {
      const res = await staff.post<{ data: ApiKeyCreated }>(`api-keys/${apiKey.id}/rotate`, {
        expiresInHours,
      })
      const { secret, rest } = splitSecret(res.data, 'plainKey')
      onSecret({
        title: `${apiKey.name} was rotated`,
        label: apiKey.type === 'secret' ? 'New secret key' : 'New publishable key',
        secret,
        envName:
          apiKey.type === 'secret' ? 'HAATBASE_SECRET_KEY' : 'NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY',
        siteKey: site,
      })
      return rest
    },
    success: () => `${apiKey.name} was rotated.`,
    invalidate: [['developers', 'keys']],
    onSuccess: onDone,
  })
  return (
    <form
      aria-label={`Rotate ${apiKey.name}`}
      onSubmit={(e) => {
        e.preventDefault()
        rotate.mutate(Number(hours))
      }}
      className="space-y-4"
    >
      {site ? (
        <Notice role="alert" className="border-destructive font-semibold">
          This site runs on this key. After you rotate it, put the new key in
          NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY and rebuild the site before the old key stops
          working.
        </Notice>
      ) : null}
      <p>
        A new key with the same settings is created. The old key keeps working for a while, so you
        can switch over without a gap.
      </p>
      <Field label="Keep the old key working for">
        {(c) => (
          <Select {...c} value={hours} onChange={(e) => setHours(e.target.value)}>
            <option value="24">24 hours</option>
            <option value="72">3 days</option>
            <option value="168">7 days</option>
            <option value="1">1 hour</option>
            <option value="0">Not at all (revoke it now)</option>
          </Select>
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={rotate.isPending}>
          {rotate.isPending ? 'Rotating…' : 'Rotate the key'}
        </Button>
      </div>
    </form>
  )
}
