'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useMe, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useRoles, useStaffMembers } from '@/features/admin/settings-queries'
import {
  assignableRoles,
  canManage,
  inviteSchema,
  STATUS_LABEL,
  toInviteBody,
  type InviteValues,
} from '@/features/admin/settings-team'
import type { RoleRow, StaffMember } from '@/features/admin/types'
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
  TextInput,
} from '../ui'

export function StaffView() {
  const { can } = usePermissions()
  const writable = can('staff:write')
  const me = useMe()
  const members = useStaffMembers()
  const roles = useRoles()
  const [inviting, setInviting] = useState(false)
  const [changing, setChanging] = useState<StaffMember | null>(null)
  const [removing, setRemoving] = useState<StaffMember | null>(null)
  const resend = useStaffMutation({
    mutationFn: (m: StaffMember) => staff.post(`staff/${m.id}/resend-invite`),
    success: (_d, m) => `The invitation was sent again to ${m.email}.`,
  })
  const remove = useStaffMutation({
    mutationFn: (m: StaffMember) => staff.delete(`staff/${m.id}`),
    success: (_d, m) => `${m.email} was removed.`,
    invalidate: [
      ['settings', 'staff'],
      ['settings', 'roles'],
    ],
    onSuccess: () => setRemoving(null),
    onError: () => setRemoving(null),
  })
  const selfId = me.data?.staff.id
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-muted-foreground">
          People who can sign in to this panel. A role decides what each of them may do.
        </p>
        {writable ? (
          <Button type="button" onClick={() => setInviting(true)}>
            <Plus aria-hidden /> Invite someone
          </Button>
        ) : null}
      </div>
      {members.isError ? (
        <ErrorPanel error={members.error} onRetry={() => void members.refetch()} />
      ) : members.isPending ? (
        <Loading text="Loading the team…" />
      ) : members.data.length === 0 ? (
        <EmptyState title="Nobody here yet" />
      ) : (
        <ul className="divide-y divide-border rounded-md border-2 border-border">
          {members.data.map((m) => {
            const manageable = writable && canManage(m, selfId)
            return (
              <li key={m.id} data-testid="member" className="flex flex-wrap items-center gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="break-all font-semibold">
                    {m.name || m.email}{' '}
                    {m.staffUserId === selfId ? (
                      <span className="font-normal text-muted-foreground">(you)</span>
                    ) : null}
                  </p>
                  <p className="break-all text-sm text-muted-foreground">
                    {m.email} · {m.role.name}
                    {m.lastLoginAt
                      ? ` · last signed in ${formatDateTime(m.lastLoginAt, 'en')}`
                      : ''}
                  </p>
                </div>
                <Badge
                  tone={m.status === 'active' ? 'good' : m.status === 'invited' ? 'warn' : 'quiet'}
                >
                  {STATUS_LABEL[m.status]}
                </Badge>
                {manageable ? (
                  <>
                    {m.status === 'invited' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={`Resend the invitation to ${m.email}`}
                        disabled={resend.isPending}
                        onClick={() => resend.mutate(m)}
                      >
                        Resend invite
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Change the role of ${m.email}`}
                      onClick={() => setChanging(m)}
                    >
                      Change role
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Remove ${m.email}`}
                      onClick={() => setRemoving(m)}
                    >
                      Remove
                    </Button>
                  </>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
      {!writable ? <Notice>Your role can see the team but not change it.</Notice> : null}

      <Modal
        open={inviting}
        onOpenChange={setInviting}
        title="Invite someone"
        description="They get an email with a link to set a password."
      >
        {inviting ? (
          <InviteForm roles={roles.data ?? []} onDone={() => setInviting(false)} />
        ) : null}
      </Modal>
      <Modal
        open={!!changing}
        onOpenChange={(o) => !o && setChanging(null)}
        title={`Change the role of ${changing?.email ?? ''}`}
      >
        {changing ? (
          <ChangeRoleForm
            member={changing}
            roles={roles.data ?? []}
            onDone={() => setChanging(null)}
          />
        ) : null}
      </Modal>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.email ?? ''}?`}
        description="They are signed out of this store at once and cannot sign in again unless you invite them again."
        confirmLabel="Remove member"
        busy={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </div>
  )
}

function RoleSelect({
  roles,
  ...props
}: { roles: RoleRow[] } & React.ComponentProps<typeof Select>) {
  return (
    <Select {...props}>
      <option value="">Choose a role…</option>
      {assignableRoles(roles).map((r) => (
        <option key={r.id} value={r.key}>
          {r.name}
        </option>
      ))}
    </Select>
  )
}

function InviteForm({ roles, onDone }: { roles: RoleRow[]; onDone: () => void }) {
  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', name: '', roleKey: '' },
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState } = form
  const { errors } = formState
  const invite = useStaffMutation({
    mutationFn: (v: InviteValues) =>
      staff.post<{ data: StaffMember }>('staff/invites', toInviteBody(v)),
    success: (d) => `An invitation was sent to ${d.data.email}.`,
    invalidate: [
      ['settings', 'staff'],
      ['settings', 'roles'],
    ],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label="Invite someone"
      onSubmit={handleSubmit((v) => invite.mutate(v))}
      className="space-y-4"
    >
      <Field label="Email" required error={errors.email?.message}>
        {(c) => <TextInput {...c} type="email" autoComplete="off" {...register('email')} />}
      </Field>
      <Field label="Name" hint="Optional." error={errors.name?.message}>
        {(c) => <TextInput {...c} autoComplete="off" {...register('name')} />}
      </Field>
      <Field label="Role" required error={errors.roleKey?.message}>
        {(c) => <RoleSelect roles={roles} {...c} {...register('roleKey')} />}
      </Field>
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={invite.isPending}>
          {invite.isPending ? 'Sending…' : 'Send invitation'}
        </Button>
      </div>
    </form>
  )
}

function ChangeRoleForm({
  member,
  roles,
  onDone,
}: {
  member: StaffMember
  roles: RoleRow[]
  onDone: () => void
}) {
  const form = useForm<{ roleKey: string }>({ defaultValues: { roleKey: member.role.key } })
  const { register, handleSubmit } = form
  const save = useStaffMutation({
    mutationFn: (v: { roleKey: string }) =>
      staff.patch<{ data: StaffMember }>(`staff/${member.id}`, { roleKey: v.roleKey }),
    success: (d) => `${d.data.email} is now ${d.data.role.name}.`,
    invalidate: [
      ['settings', 'staff'],
      ['settings', 'roles'],
    ],
    onSuccess: onDone,
  })
  return (
    <form
      aria-label="Change role"
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
    >
      <Field label="Role">
        {(c) => <RoleSelect roles={roles} {...c} {...register('roleKey')} />}
      </Field>
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save role'}
        </Button>
      </div>
    </form>
  )
}
