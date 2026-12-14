'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { useEntitlements, usePermissions, useStaffMutation } from '@/features/admin/hooks'
import { useRoles } from '@/features/admin/settings-queries'
import {
  emptyRole,
  newRoleSchema,
  permissionRows,
  roleFormValues,
  roleKeyFrom,
  roleSchema,
  toCreateRoleBody,
  toPatchRoleBody,
  togglePermission,
  type RoleFormValues,
} from '@/features/admin/settings-team'
import type { Permission, RoleRow } from '@/features/admin/types'
import {
  Badge,
  CheckRow,
  ConfirmDialog,
  ErrorPanel,
  Field,
  Loading,
  Modal,
  Notice,
  TextInput,
} from '../ui'

const ROWS = permissionRows()

export function RolesView() {
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const query = useRoles()
  const custom = plan.has('roles.custom.enabled')
  const writable = can('staff:write') && custom
  const [editing, setEditing] = useState<RoleRow | 'new' | null>(null)
  const [removing, setRemoving] = useState<RoleRow | null>(null)
  const remove = useStaffMutation({
    mutationFn: (r: RoleRow) => staff.delete(`roles/${r.id}`),
    success: (_d, r) => `Role "${r.name}" deleted.`,
    invalidate: [['settings', 'roles']],
    onSuccess: () => setRemoving(null),
    onError: () => setRemoving(null),
  })
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-muted-foreground">
          A role is a set of permissions. The three built-in roles cannot be changed.
        </p>
        {writable ? (
          <Button type="button" onClick={() => setEditing('new')}>
            <Plus aria-hidden /> New role
          </Button>
        ) : null}
      </div>
      {!custom ? (
        <Notice>Custom roles are not part of your plan. You can use the built-in roles.</Notice>
      ) : null}
      {query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading text="Loading the roles…" />
      ) : (
        <ul className="space-y-3">
          {query.data.map((r) => (
            <li key={r.id} data-testid="role" className="rounded-md border-2 border-border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 flex-1 text-lg font-bold">
                  {r.name}{' '}
                  <span className="font-mono text-sm font-normal text-muted-foreground">
                    {r.key}
                  </span>
                </h2>
                {r.isSystem ? <Badge>Built in</Badge> : null}
                <span className="text-sm text-muted-foreground">
                  {r.memberCount} {r.memberCount === 1 ? 'member' : 'members'}
                </span>
                {writable && !r.isSystem ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      aria-label={`Edit role ${r.name}`}
                      onClick={() => setEditing(r)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Delete role ${r.name}`}
                      onClick={() => setRemoving(r)}
                    >
                      Delete
                    </Button>
                  </>
                ) : null}
              </div>
              <p className="mt-2 text-sm">
                <span className="font-semibold">Permissions:</span>{' '}
                {r.permissions.length === 0 ? 'none' : r.permissions.join(', ')}
              </p>
            </li>
          ))}
        </ul>
      )}
      {!can('staff:write') ? <Notice>Your role can see roles but not change them.</Notice> : null}
      <Modal
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === 'new' ? 'New role' : `Edit role ${editing?.name ?? ''}`}
      >
        {editing ? (
          <RoleForm
            role={editing === 'new' ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Modal>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Delete the role "${removing?.name ?? ''}"?`}
        description="A role that someone still holds cannot be deleted: move them to another role first."
        confirmLabel="Delete role"
        busy={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </div>
  )
}

export function PermissionPicker({
  value,
  onChange,
  error,
}: {
  value: string[]
  onChange: (v: string[]) => void
  error?: string | undefined
}) {
  const { can } = usePermissions()
  const box = (p: Permission | null, label: string) =>
    p ? (
      <CheckRow
        label={label}
        checked={value.includes(p)}
        // You can only hand out what you hold yourself (the API refuses the rest).
        disabled={!can(p) && !value.includes(p)}
        onChange={(e) => onChange(togglePermission(value, p, e.target.checked))}
      />
    ) : (
      <span />
    )
  return (
    <fieldset
      className="rounded-md border-2 border-border p-3"
      aria-describedby={error ? 'perm-err' : undefined}
    >
      <legend className="px-1 font-semibold">Permissions</legend>
      <p className="text-sm text-muted-foreground">
        You can only give permissions you have yourself.
      </p>
      <ul className="mt-2 divide-y divide-border">
        {ROWS.map((r) => (
          <li key={r.area} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 py-1">
            <span className="font-semibold">{r.label}</span>
            <span className="min-w-24">{box(r.read, 'View')}</span>
            <span className="min-w-24">{box(r.write, 'Change')}</span>
          </li>
        ))}
      </ul>
      {error ? (
        <p id="perm-err" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

function RoleForm({ role, onDone }: { role?: RoleRow | undefined; onDone: () => void }) {
  const form = useForm<RoleFormValues>({
    resolver: zodResolver(role ? roleSchema : newRoleSchema),
    defaultValues: role ? roleFormValues(role) : emptyRole,
    shouldFocusError: true,
  })
  const { register, handleSubmit, formState, control, setValue } = form
  const { errors, dirtyFields } = formState
  const save = useStaffMutation({
    mutationFn: (v: RoleFormValues) =>
      role
        ? staff.patch<{ data: RoleRow }>(`roles/${role.id}`, toPatchRoleBody(v))
        : staff.post<{ data: RoleRow }>('roles', toCreateRoleBody(v)),
    success: (d) => (role ? `Role "${d.data.name}" saved.` : `Role "${d.data.name}" created.`),
    invalidate: [['settings', 'roles']],
    onSuccess: onDone,
  })
  return (
    <form
      noValidate
      aria-label={role ? 'Edit role' : 'New role'}
      onSubmit={handleSubmit((v) => save.mutate(v))}
      className="space-y-4"
    >
      <Field label="Name" required error={errors.name?.message}>
        {(c) => (
          <TextInput
            {...c}
            {...register('name', {
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                if (!role && !dirtyFields.key) setValue('key', roleKeyFrom(e.target.value))
              },
            })}
          />
        )}
      </Field>
      <Field
        label="Key"
        required={!role}
        hint={
          role
            ? 'The key cannot change.'
            : 'Used when assigning the role. Lowercase letters, digits, - and _.'
        }
        error={errors.key?.message}
      >
        {(c) => (
          <TextInput
            {...c}
            readOnly={!!role}
            autoComplete="off"
            spellCheck={false}
            {...register('key')}
          />
        )}
      </Field>
      <Controller
        control={control}
        name="permissions"
        render={({ field }) => (
          <PermissionPicker
            value={field.value}
            onChange={field.onChange}
            error={errors.permissions?.message}
          />
        )}
      />
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : role ? 'Save role' : 'Create role'}
        </Button>
      </div>
    </form>
  )
}
