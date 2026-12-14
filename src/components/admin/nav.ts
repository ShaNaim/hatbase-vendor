import type { Permission } from '@/features/admin/types'

export type NavItem = {
  href: string
  label: string
  /** Hidden for staff whose role lacks it. The API still decides; this only avoids dead ends. */
  permission?: Permission
}

/** One list of sections. Adding a page to the panel means adding a line here. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/orders', label: 'Orders', permission: 'orders:read' },
  { href: '/admin/products', label: 'Products', permission: 'products:read' },
  { href: '/admin/categories', label: 'Categories', permission: 'categories:read' },
  { href: '/admin/collections', label: 'Collections', permission: 'categories:read' },
  { href: '/admin/customers', label: 'Customers', permission: 'customers:read' },
  { href: '/admin/coupons', label: 'Coupons', permission: 'coupons:read' },
  // Every role may open it: the section list inside leaves out what the role cannot read.
  { href: '/admin/settings', label: 'Settings' },
  { href: '/admin/billing', label: 'Billing', permission: 'billing:read' },
  // Every role may open it: the part list inside leaves out what the role cannot read.
  { href: '/admin/developers', label: 'Developers' },
]

/** `/admin` matches only itself; every other section also owns the pages under it. */
export function isCurrent(href: string, current: string): boolean {
  if (href === '/admin') return current === '/admin'
  return current === href || current.startsWith(`${href}/`)
}
