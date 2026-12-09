import type { Permission } from '@/features/admin/types'

export type SettingsSection = {
  key: string
  label: string
  href: string
  /** Needed to see the section. The API decides; this only avoids dead ends. */
  read: Permission
  write: Permission
}

/** The settings area's own navigation. Adding a section means adding a line here and a page. */
export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  {
    key: 'store',
    label: 'Store',
    href: '/admin/settings/store',
    read: 'store:read',
    write: 'store:write',
  },
  {
    key: 'branding',
    label: 'Branding',
    href: '/admin/settings/branding',
    read: 'store:read',
    write: 'store:write',
  },
  {
    key: 'policies',
    label: 'Policies',
    href: '/admin/settings/policies',
    read: 'store:read',
    write: 'store:write',
  },
  {
    key: 'pages',
    label: 'Pages',
    href: '/admin/settings/pages',
    read: 'store:read',
    write: 'store:write',
  },
  {
    key: 'shipping',
    label: 'Shipping',
    href: '/admin/settings/shipping',
    read: 'shipping:read',
    write: 'shipping:write',
  },
  {
    key: 'payments',
    label: 'Payments',
    href: '/admin/settings/payments',
    read: 'store:read',
    write: 'store:write',
  },
  {
    key: 'notifications',
    label: 'Notifications',
    href: '/admin/settings/notifications',
    read: 'notifications:read',
    write: 'notifications:write',
  },
  {
    key: 'test-recipients',
    label: 'Test recipients',
    href: '/admin/settings/test-recipients',
    read: 'notifications:read',
    write: 'notifications:write',
  },
  {
    key: 'staff',
    label: 'Staff',
    href: '/admin/settings/staff',
    read: 'staff:read',
    write: 'staff:write',
  },
  {
    key: 'roles',
    label: 'Roles',
    href: '/admin/settings/roles',
    read: 'staff:read',
    write: 'staff:write',
  },
]

export function sectionOf(key: string): SettingsSection {
  const found = SETTINGS_SECTIONS.find((s) => s.key === key)
  if (!found) throw new Error(`No settings section "${key}".`)
  return found
}
