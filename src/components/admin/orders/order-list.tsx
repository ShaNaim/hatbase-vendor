'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { usePermissions, useUrlFilters } from '@/features/admin/hooks'
import {
  CONFIRMATION_LABEL,
  METHOD_LABEL,
  ORDER_FILTER_KEYS,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  SOURCE_LABEL,
  type OrderFilters,
} from '@/features/admin/order-logic'
import { useOrders } from '@/features/admin/queries'
import { formatBdt, formatDateTime } from '@/lib/format'
import {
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
import { OrderBadges } from './badges'

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ))

export function OrderList() {
  const { can } = usePermissions()
  const [filters, setFilters] = useUrlFilters(ORDER_FILTER_KEYS)
  const list = useOrders(filters as OrderFilters)

  const [typed, setTyped] = useState(filters.q)
  useEffect(() => {
    if (typed === filters.q) return
    const t = setTimeout(() => setFilters({ q: typed.trim() }), 350)
    return () => clearTimeout(t)
  }, [typed, filters.q, setFilters])

  const rows = list.data?.pages.flatMap((p) => p.data) ?? []
  const filtered = ORDER_FILTER_KEYS.some((k) => filters[k])
  const bad = filters.from && filters.to && filters.from > filters.to

  return (
    <div>
      <PageHeader title="Orders" description="Orders placed in the shop and by phone.">
        {can('orders:write') ? (
          <Button asChild>
            <Link href="/admin/orders/new">New phone order</Link>
          </Button>
        ) : null}
      </PageHeader>

      <form
        role="search"
        aria-label="Filter orders"
        onSubmit={(e) => e.preventDefault()}
        className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Field label="Search" hint="Number, name, phone or email" className="sm:col-span-2">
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
              {options(ORDER_STATUS_LABEL)}
            </Select>
          )}
        </Field>
        <Field label="Payment">
          {(c) => (
            <Select
              {...c}
              value={filters.paymentStatus}
              onChange={(e) => setFilters({ paymentStatus: e.target.value })}
            >
              <option value="">All</option>
              {options(PAYMENT_STATUS_LABEL)}
            </Select>
          )}
        </Field>
        <Field label="Confirmation">
          {(c) => (
            <Select
              {...c}
              value={filters.confirmationStatus}
              onChange={(e) => setFilters({ confirmationStatus: e.target.value })}
            >
              <option value="">All</option>
              {options(CONFIRMATION_LABEL)}
            </Select>
          )}
        </Field>
        <Field label="Payment method">
          {(c) => (
            <Select
              {...c}
              value={filters.paymentMethod}
              onChange={(e) => setFilters({ paymentMethod: e.target.value })}
            >
              <option value="">All</option>
              {options(METHOD_LABEL)}
            </Select>
          )}
        </Field>
        <Field label="Source">
          {(c) => (
            <Select
              {...c}
              value={filters.source}
              onChange={(e) => setFilters({ source: e.target.value })}
            >
              <option value="">All</option>
              {options(SOURCE_LABEL)}
            </Select>
          )}
        </Field>
        <Field label="Placed from">
          {(c) => (
            <TextInput
              {...c}
              type="date"
              value={filters.from}
              onChange={(e) => setFilters({ from: e.target.value })}
            />
          )}
        </Field>
        <Field label="Placed until" error={bad ? 'This is before the start date.' : undefined}>
          {(c) => (
            <TextInput
              {...c}
              type="date"
              value={filters.to}
              onChange={(e) => setFilters({ to: e.target.value })}
            />
          )}
        </Field>
        {filtered ? (
          <div className="flex items-end">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setTyped('')
                setFilters(Object.fromEntries(ORDER_FILTER_KEYS.map((k) => [k, ''])))
              }}
            >
              Clear filters
            </Button>
          </div>
        ) : null}
      </form>

      {!can('orders:read') ? (
        <Notice>Your role cannot see orders.</Notice>
      ) : list.isError ? (
        <ErrorPanel error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading text="Loading orders…" />
      ) : rows.length === 0 ? (
        <EmptyState title={filtered ? 'No orders match.' : 'No orders yet.'}>
          {filtered ? 'Try fewer filters.' : 'Orders from the shop appear here.'}
        </EmptyState>
      ) : (
        <>
          <ul
            className="divide-y divide-border rounded-md border-2 border-border"
            aria-label="Orders"
          >
            {rows.map((o) => (
              <li
                key={o.id}
                data-testid="order-row"
                className="grid gap-x-4 gap-y-1 p-3 sm:grid-cols-[8rem_1fr_auto] sm:items-center"
              >
                <Link
                  href={`/admin/orders/${o.id}`}
                  className="inline-flex min-h-11 items-center font-bold"
                >
                  Order #{o.number}
                </Link>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{o.customer.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDateTime(o.placedAt, 'en')} · {o.itemCount}{' '}
                    {o.itemCount === 1 ? 'item' : 'items'} · {SOURCE_LABEL[o.source]}
                  </p>
                  <div className="mt-1">
                    <OrderBadges order={o} />
                  </div>
                </div>
                <p className="text-lg font-bold sm:text-right">{formatBdt(o.grandTotal, 'en')}</p>
              </li>
            ))}
          </ul>
          <LoadMore
            noun="orders"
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
