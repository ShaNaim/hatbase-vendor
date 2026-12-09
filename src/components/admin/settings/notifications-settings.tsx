'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useEntitlements, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import {
  AUDIENCES,
  CHANNEL_LABEL,
  groupSettings,
  senderSchema,
  senderValues,
  settingId,
  toggleBody,
  toSenderBody,
  type SenderValues,
} from '@/features/admin/settings-notifications'
import {
  useEmailSettings,
  useNotificationSettings,
  useWhatsappAccount,
  useWhatsappTemplates,
} from '@/features/admin/settings-queries'
import type { EmailSettings, NotificationSetting } from '@/features/admin/types'
import { formatDateTime } from '@/lib/format'
import { Badge, CheckRow, ErrorPanel, Field, Loading, Notice, TextInput } from '../ui'
import { EmailTemplates } from './email-templates'

export function NotificationsView() {
  return (
    <div className="space-y-10">
      <Toggles />
      <Sender />
      <EmailTemplates />
      <Whatsapp />
    </div>
  )
}

function Toggles() {
  const { can } = usePermissions()
  const writable = can('notifications:write')
  const query = useNotificationSettings()
  const toggle = useStaffMutation({
    mutationFn: (v: { entry: NotificationSetting; enabled: boolean }) =>
      staff.put<{ data: NotificationSetting[] }>(
        'notifications/settings',
        toggleBody(v.entry, v.enabled),
      ),
    success: (_d, v) =>
      `${CHANNEL_LABEL[v.entry.channel]} for "${v.entry.description}" ${v.enabled ? 'switched on' : 'switched off'}.`,
    invalidate: [['settings', 'notifications']],
  })
  return (
    <section aria-labelledby="toggles-h" className="space-y-4">
      <h2 id="toggles-h" className="text-xl font-bold">
        Which messages are sent
      </h2>
      <p className="text-muted-foreground">
        Password resets, email checks and one-time codes always go out. They are not listed here.
      </p>
      {query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading text="Loading the notifications…" />
      ) : (
        AUDIENCES.map((a) => (
          <fieldset key={a.key} className="min-w-0 rounded-md border-2 border-border p-4">
            <legend className="px-1 font-bold">{a.label}</legend>
            <ul className="divide-y divide-border">
              {groupSettings(query.data, a.key).map((g) => (
                <li key={g.eventKey} className="py-2">
                  <p className="font-semibold">{g.description}</p>
                  <div className="flex flex-wrap gap-x-6">
                    {g.entries.map((e) => (
                      <CheckRow
                        key={settingId(e)}
                        label={CHANNEL_LABEL[e.channel]}
                        checked={e.enabled}
                        disabled={!writable || toggle.isPending}
                        data-testid={`toggle-${settingId(e)}`}
                        aria-label={`${CHANNEL_LABEL[e.channel]}: ${g.description} (${a.key === 'staff' ? 'team' : 'customer'})`}
                        onChange={(ev) => toggle.mutate({ entry: e, enabled: ev.target.checked })}
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </fieldset>
        ))
      )}
      {!writable ? <Notice>Your role can read these settings but not change them.</Notice> : null}
    </section>
  )
}

function Sender() {
  const { can } = usePermissions()
  const query = useEmailSettings()
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
  if (query.isPending) return <Loading text="Loading the email sender…" />
  return <SenderForm settings={query.data} writable={can('notifications:write')} />
}

function SenderForm({ settings, writable }: { settings: EmailSettings; writable: boolean }) {
  const form = useForm<SenderValues>({
    resolver: zodResolver(senderSchema),
    values: senderValues(settings),
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState } = form
  const save = useStaffMutation({
    mutationFn: (v: SenderValues) =>
      staff.put<{ data: EmailSettings }>('email/settings', toSenderBody(v)),
    success: 'Email sender saved.',
    invalidate: [['settings', 'email']],
  })
  return (
    <section aria-labelledby="sender-h">
      <h2 id="sender-h" className="text-xl font-bold">
        Email sender
      </h2>
      <form
        noValidate
        aria-label="Email sender"
        onSubmit={handleSubmit((v) => save.mutate(v))}
        className="mt-3 space-y-4"
      >
        <fieldset disabled={!writable} className="min-w-0 space-y-4">
          <Field
            label="Sender name"
            hint="Shown as the sender. Empty means the store name. The address itself is the platform's."
            error={formState.errors.fromName?.message}
          >
            {(c) => <TextInput {...c} {...register('fromName')} />}
          </Field>
          <Field
            label="Reply-to address"
            hint="Where replies go. Empty means replies are not directed anywhere."
            error={formState.errors.replyTo?.message}
          >
            {(c) => <TextInput {...c} type="email" autoComplete="off" {...register('replyTo')} />}
          </Field>
        </fieldset>
        <Button type="submit" disabled={!writable || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save email sender'}
        </Button>
      </form>
    </section>
  )
}

function Whatsapp() {
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const account = useWhatsappAccount()
  const templates = useWhatsappTemplates()
  const own = plan.has('whatsapp.own_number.enabled')
  const sync = useStaffMutation({
    mutationFn: () => staff.post<{ data: { status: string } }>('whatsapp/templates/sync'),
    success: 'Sync started. The list updates in a moment.',
    invalidate: [['settings', 'whatsapp-templates']],
  })
  return (
    <section aria-labelledby="wa-h" className="space-y-4">
      <h2 id="wa-h" className="text-xl font-bold">
        WhatsApp
      </h2>
      {account.isError ? (
        <ErrorPanel error={account.error} onRetry={() => void account.refetch()} />
      ) : account.isPending ? (
        <Loading text="Loading WhatsApp…" />
      ) : account.data ? (
        <div className="rounded-md border-2 border-border p-4">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            Your own number {account.data.displayPhone ?? ''}
            <Badge tone={account.data.status === 'active' ? 'good' : 'quiet'}>
              {account.data.status === 'active' ? 'Active' : 'Disabled'}
            </Badge>
            {account.data.qualityRating ? (
              <Badge>Quality {account.data.qualityRating}</Badge>
            ) : null}
          </p>
          <p className="text-sm text-muted-foreground">
            Connecting or removing a number is done with the platform team, because it needs your
            Meta credentials.
          </p>
        </div>
      ) : (
        <p>Messages go out from the platform&apos;s shared WhatsApp number.</p>
      )}
      {!own ? <Notice>Using your own WhatsApp number is not part of your plan.</Notice> : null}
      {account.data && own && can('notifications:write') ? (
        <Button
          type="button"
          variant="outline"
          disabled={sync.isPending}
          onClick={() => sync.mutate()}
        >
          {sync.isPending ? 'Starting…' : 'Sync templates'}
        </Button>
      ) : null}
      <h3 className="text-lg font-bold">WhatsApp templates</h3>
      {templates.isError ? (
        <ErrorPanel error={templates.error} onRetry={() => void templates.refetch()} />
      ) : templates.isPending ? (
        <Loading />
      ) : templates.data.length === 0 ? (
        <p className="text-muted-foreground">No templates yet. Only approved ones can be sent.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border-2 border-border">
          {templates.data.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 p-3">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{t.name}</span>{' '}
                <span className="text-sm text-muted-foreground">
                  {t.language} · {t.category}
                  {t.lastSyncedAt ? ` · synced ${formatDateTime(t.lastSyncedAt, 'en')}` : ''}
                </span>
              </span>
              <Badge
                tone={t.status === 'approved' ? 'good' : t.status === 'rejected' ? 'bad' : 'warn'}
              >
                {t.status}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
