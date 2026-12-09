import { z } from 'zod'
import { PERMISSIONS, type Permission, type RoleRow, type StaffMember } from './types'

export const ROLE_KEY = /^[a-z][a-z0-9_-]{1,39}$/

/** "Shop helper" -> "shop-helper": a suggestion for the key box. */
export function roleKeyFrom(name: string): string {
  const k = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .replace(/-+$/, '')
    .slice(0, 40)
  return k
}

export const roleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(80, 'The name can have at most 80 characters.'),
  key: z.string().trim(),
  permissions: z.array(z.string()).min(1, 'Choose at least one permission.'),
})
export type RoleFormValues = z.infer<typeof roleSchema>

/** The key is checked only when creating a role (it cannot change afterwards). */
export const newRoleSchema = roleSchema.refine((v) => ROLE_KEY.test(v.key), {
  path: ['key'],
  message: 'Use 2-40 lowercase letters, digits, - or _, starting with a letter.',
})

export const emptyRole: RoleFormValues = { name: '', key: '', permissions: [] }

export const roleFormValues = (r: RoleRow): RoleFormValues => ({
  name: r.name,
  key: r.key,
  permissions: [...r.permissions],
})

/** Always in the API's own order, without repeats or words it does not know. */
export function normalisePermissions(list: readonly string[]): Permission[] {
  const set = new Set(list)
  return PERMISSIONS.filter((p) => set.has(p))
}

export function togglePermission(
  list: readonly string[],
  permission: Permission,
  on: boolean,
): Permission[] {
  const set = new Set(list)
  if (on) set.add(permission)
  else set.delete(permission)
  return normalisePermissions([...set])
}

export const toCreateRoleBody = (v: RoleFormValues) => ({
  key: v.key.trim(),
  name: v.name.trim(),
  permissions: normalisePermissions(v.permissions),
})

export const toPatchRoleBody = (v: RoleFormValues) => ({
  name: v.name.trim(),
  permissions: normalisePermissions(v.permissions),
})

const LABELS: Record<string, string> = {
  store: 'Store settings',
  products: 'Products',
  categories: 'Categories and collections',
  media: 'Pictures and files',
  customers: 'Customers',
  orders: 'Orders',
  coupons: 'Coupons',
  shipping: 'Shipping',
  reviews: 'Reviews',
  notifications: 'Notifications',
  webhooks: 'Webhooks',
  api_keys: 'API keys',
  staff: 'Staff and roles',
  billing: 'Billing',
  analytics: 'Reports',
  audit: 'Audit log',
}

export type PermissionRow = {
  area: string
  label: string
  read: Permission | null
  write: Permission | null
}

/** One row per area, with its read and write permission. */
export function permissionRows(): PermissionRow[] {
  const rows = new Map<string, PermissionRow>()
  for (const p of PERMISSIONS) {
    const [area, kind] = p.split(':') as [string, 'read' | 'write']
    const row = rows.get(area) ?? { area, label: LABELS[area] ?? area, read: null, write: null }
    row[kind] = p
    rows.set(area, row)
  }
  return [...rows.values()]
}

export const inviteSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter an email address.')
    .refine(
      (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      'Enter an email address like name@example.com.',
    ),
  name: z.string().trim().max(120, 'The name can have at most 120 characters.'),
  roleKey: z.string().min(1, 'Choose a role.'),
})
export type InviteValues = z.infer<typeof inviteSchema>

export const toInviteBody = (v: InviteValues) => ({
  email: v.email.trim(),
  ...(v.name.trim() ? { name: v.name.trim() } : {}),
  roleKey: v.roleKey,
})

/** Roles that can be given to a member: never the owner's. */
export const assignableRoles = (roles: readonly RoleRow[]): RoleRow[] =>
  roles.filter((r) => r.key !== 'owner')

/** Nobody may change or remove the owner or themselves (the API refuses both). */
export function canManage(member: StaffMember, selfStaffId: string | undefined): boolean {
  return member.role.key !== 'owner' && member.staffUserId !== selfStaffId
}

export const STATUS_LABEL: Record<StaffMember['status'], string> = {
  invited: 'Invited',
  active: 'Active',
  disabled: 'Disabled',
}
