'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { usePermissions, useUrlFilters } from '@/features/admin/hooks'
import { CUSTOMER_FILTER_KEYS, useCustomers, type CustomerFilters } from '@/features/admin/queries'
import { formatBdt, formatDate } from '@/lib/format'
import {
  Badge,
  EmptyState,
  ErrorPanel,
  Field,
  LoadMore,
  Loading,
  Notice,
  PageHeader,
  Select,
  TextInput,
} from '../ui'

export function CustomerList() {
  const { can } = usePermissions()
  const [filters, setFilters] = useUrlFilters(CUSTOMER_FILTER_KEYS)
  const list = useCustomers(filters as CustomerFilters)
  const [typed, setTyped] = useState(filters.q)
  useEffect(() => {
    if (typed === filters.q) return
    const t = setTimeout(() => setFilters({ q: typed.trim() }), 350)
    return () => clearTimeout(t)
  }, [typed, filters.q, setFilters])

  const rows = list.data?.pages.flatMap((p) => p.data) ?? []
  const filtered = CUSTOMER_FILTER_KEYS.some((k) => filters[k])
  return (
    <div>
      <PageHeader title="Customers" description="People who have ordered or made an account." />
      <form
        role="search"
        aria-label="Filter customers"
        onSubmit={(e) => e.preventDefault()}
        className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <Field label="Search" hint="Name, email or phone">
          {(c) => (
            <TextInput
              {...c}
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Status">
          {(c) => (
            <Select
              {...c}
              value={filters.status}
              onChange={(e) => setFilters({ status: e.target.value })}
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </Select>
          )}
        </Field>
        {filtered ? (
          <div className="flex items-end">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setTyped('')
                setFilters({ q: '', status: '' })
              }}
            >
              Clear filters
            </Button>
          </div>
        ) : null}
      </form>
      {!can('customers:read') ? (
        <Notice>Your role cannot see customers.</Notice>
      ) : list.isError ? (
        <ErrorPanel error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading text="Loading customers…" />
      ) : rows.length === 0 ? (
        <EmptyState title={filtered ? 'No customers match.' : 'No customers yet.'} />
      ) : (
        <>
          <ul
            className="divide-y divide-border rounded-md border-2 border-border"
            aria-label="Customers"
          >
            {rows.map((c) => (
              <li
                key={c.id}
                data-testid="customer-row"
                className="grid gap-x-4 gap-y-1 p-3 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <Link
                    href={`/admin/customers/${c.id}`}
                    className="block min-h-11 truncate py-2 font-bold"
                  >
                    {c.name}
                  </Link>
                  <p className="truncate text-sm text-muted-foreground">
                    {[c.phone, c.email].filter(Boolean).join(' · ') || 'No contact details'}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Joined {formatDate(c.createdAt, 'en')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                  {c.status === 'disabled' ? <Badge tone="bad">Disabled</Badge> : null}
                  <span>
                    {c.ordersCount} {c.ordersCount === 1 ? 'order' : 'orders'}
                  </span>
                  <span className="font-semibold">{formatBdt(c.totalSpent, 'en')}</span>
                </div>
              </li>
            ))}
          </ul>
          <LoadMore
            noun="customers"
            shown={rows.length}
            hasMore={!!list.hasNextPage}
            loading={list.isFetchingNextPage}
            onMore={() => void list.fetchNextPage()}
          />
        </>
      )}
    </div>
  )
}
