'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { usePermissions } from '@/features/admin/hooks'
import { Notice, PageHeader } from '../ui'
import { SETTINGS_SECTIONS, sectionOf } from './sections'

/**
 * The frame of every settings page: a side list on a wide screen, a select on a phone, and the
 * section beside it. Sections the role cannot read are left out of the list.
 */
export function SettingsFrame({
  current,
  title,
  description,
  children,
}: {
  current: string
  title?: string
  description?: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const { can } = usePermissions()
  const sections = SETTINGS_SECTIONS.filter((s) => can(s.read))
  const here = sectionOf(current)
  return (
    <div className="max-w-6xl">
      <PageHeader
        title={title ?? `Settings: ${here.label}`}
        {...(description ? { description } : {})}
      />
      <div className="md:flex md:gap-8">
        <div className="md:w-56 md:shrink-0">
          <div className="mb-5 md:hidden">
            <label htmlFor="settings-section" className="font-semibold">
              Settings section
            </label>
            <select
              id="settings-section"
              className="mt-1 block min-h-11 w-full rounded-md border-2 border-border bg-background px-3 py-2"
              value={here.href}
              onChange={(e) => router.push(e.target.value)}
            >
              {sections.map((s) => (
                <option key={s.key} value={s.href}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <nav aria-label="Settings" className="mb-6 hidden md:block">
            <ul>
              {sections.map((s) => (
                <li key={s.key}>
                  <Link
                    href={s.href}
                    aria-current={s.key === current ? 'page' : undefined}
                    className="flex min-h-11 items-center rounded-md px-3 font-semibold no-underline hover:bg-surface aria-[current=page]:bg-surface aria-[current=page]:text-primary"
                  >
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="min-w-0 flex-1">
          {can(here.read) ? children : <Notice>Your role cannot view these settings.</Notice>}
        </div>
      </div>
    </div>
  )
}
