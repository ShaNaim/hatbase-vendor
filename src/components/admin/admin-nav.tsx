'use client'

import Link from 'next/link'
import { usePermissions } from '@/features/admin/hooks'
import { isCurrent, NAV_ITEMS } from './nav'

export function AdminNav({ current }: { current: string }) {
  const { can } = usePermissions()
  return (
    <nav aria-label="Admin" className="px-2">
      <ul>
        {NAV_ITEMS.filter((item) => !item.permission || can(item.permission)).map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isCurrent(item.href, current) ? 'page' : undefined}
              className="flex min-h-11 items-center rounded-md px-2 font-semibold no-underline hover:bg-background aria-[current=page]:bg-background aria-[current=page]:text-primary"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
