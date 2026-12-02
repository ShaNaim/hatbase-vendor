/**
 * Storefront navigation. Only pages that exist are listed: shop, search and cart
 * arrive in later phases and get added here when they do.
 */
export const navItems = [{ key: 'home', href: '/' }] as const
export type NavItem = (typeof navItems)[number]
