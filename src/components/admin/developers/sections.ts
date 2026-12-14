import type { Permission } from '@/features/admin/types'

export type DeveloperSection = {
  key: string
  label: string
  href: string
  /** Needed to see the section. The API decides; this only avoids dead ends. */
  read: Permission
  write?: Permission
}

/** The Developers area's own navigation. A new part means a line here and a page. */
export const DEVELOPER_SECTIONS: readonly DeveloperSection[] = [
  {
    key: 'api-keys',
    label: 'API keys',
    href: '/admin/developers',
    read: 'api_keys:read',
    write: 'api_keys:write',
  },
  {
    key: 'webhooks',
    label: 'Webhooks',
    href: '/admin/developers/webhooks',
    read: 'webhooks:read',
    write: 'webhooks:write',
  },
  {
    key: 'messages',
    label: 'Messages',
    href: '/admin/developers/messages',
    read: 'notifications:read',
  },
  {
    key: 'audit-log',
    label: 'Audit log',
    href: '/admin/developers/audit-log',
    read: 'audit:read',
  },
]

export function developerSection(key: string): DeveloperSection {
  const found = DEVELOPER_SECTIONS.find((s) => s.key === key)
  if (!found) throw new Error(`No developers section "${key}".`)
  return found
}
