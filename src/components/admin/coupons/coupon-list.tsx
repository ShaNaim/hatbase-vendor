'use client'

import { Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import { describeDiscount } from '@/features/admin/coupon-form'
import {
  useEntitlements,
  usePermissions,
  useStaffMutation,
  useUrlFilters,
} from '@/features/admin/hooks'
import { COUPON_FILTER_KEYS, useCoupons, type CouponFilters } from '@/features/admin/queries'
import type { CouponRow } from '@/features/admin/types'
import { formatBdt, formatDateTime } from '@/lib/format'
import {
  Badge,
  ConfirmDialog,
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

/** The coupons the plan allows; a plan without them gets a note instead of a list. */
export function PlanGate({ children }: { children: React.ReactNode }) {
  const { plan, isError } = useEntitlements()
  // Wait for the plan, so a plan without coupons never makes the calls; if the plan cannot be
  // read, show the page anyway and let the API have the last word.
  if (!plan.ready && !isError) return <Loading text="Checking your plan…" />
  if (isError || plan.has('coupons.enabled')) return <>{children}</>
  return (
    <div>
      <PageHeader title="Coupons" />
      <Notice>Coupons are not part of your plan. A bigger plan includes them.</Notice>
    </div>
  )
}

function When({ c }: { c: CouponRow }) {
  if (!c.startsAt && !c.endsAt) return <>No dates</>
  return (
    <>
      {c.startsAt ? `From ${formatDateTime(c.startsAt, 'en')}` : ''}
      {c.startsAt && c.endsAt ? ' ' : ''}
      {c.endsAt ? `Until ${formatDateTime(c.endsAt, 'en')}` : ''}
    </>
  )
}

function Rows() {
  const { can } = usePermissions()
  const [filters, setFilters] = useUrlFilters(COUPON_FILTER_KEYS)
  const list = useCoupons(filters as CouponFilters)
  const [typed, setTyped] = useState(filters.q)
  useEffect(() => {
    if (typed === filters.q) return
    const t = setTimeout(() => setFilters({ q: typed.trim() }), 350)
    return () => clearTimeout(t)
  }, [typed, filters.q, setFilters])
  const [deleting, setDeleting] = useState<CouponRow | null>(null)
  const remove = useStaffMutation({
    mutationFn: (c: CouponRow) => staff.delete(`coupons/${c.id}`),
    success: (_d, c) => `Coupon ${c.code} deleted.`,
    invalidate: [['coupons']],
    onSuccess: () => setDeleting(null),
    onError: () => setDeleting(null),
  })
  const rows = list.data?.pages.flatMap((p) => p.data) ?? []
  const filtered = COUPON_FILTER_KEYS.some((k) => filters[k])
  const writable = can('coupons:write')
  return (
    <div>
      <PageHeader title="Coupons" description="Codes shoppers type in the cart to get a discount.">
        {writable ? (
          <Button asChild>
            <Link href="/admin/coupons/new">
              <Plus aria-hidden /> New coupon
            </Link>
          </Button>
        ) : null}
      </PageHeader>
      <form
        role="search"
        aria-label="Filter coupons"
        onSubmit={(e) => e.preventDefault()}
        className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <Field label="Search" hint="Part of the code">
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
      {!can('coupons:read') ? (
        <Notice>Your role cannot see coupons.</Notice>
      ) : list.isError ? (
        <ErrorPanel error={list.error} onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Loading text="Loading coupons…" />
      ) : rows.length === 0 ? (
        <EmptyState title={filtered ? 'No coupons match.' : 'No coupons yet.'} />
      ) : (
        <>
          <ul
            className="divide-y divide-border rounded-md border-2 border-border"
            aria-label="Coupons"
          >
            {rows.map((c) => (
              <li
                key={c.id}
                data-testid="coupon-row"
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3"
              >
                <div className="min-w-0">
                  <Link
                    href={`/admin/coupons/${c.id}`}
                    className="inline-flex min-h-11 items-center font-mono font-bold"
                  >
                    {c.code}
                  </Link>
                  <p>
                    {describeDiscount(c, (p) => formatBdt(p, 'en'))}
                    {c.minSubtotal ? ` · orders over ${formatBdt(c.minSubtotal, 'en')}` : ''}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Used {c.usedCount}
                    {c.usageLimit ? ` of ${c.usageLimit}` : ''} · <When c={c} />
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={c.status === 'active' ? 'good' : 'quiet'}>
                    {c.status === 'active' ? 'Active' : 'Disabled'}
                  </Badge>
                  {writable ? (
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Delete ${c.code}`}
                      onClick={() => setDeleting(c)}
                    >
                      <Trash2 aria-hidden /> Delete
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <LoadMore
            noun="coupons"
            shown={rows.length}
            hasMore={!!list.hasNextPage}
            loading={list.isFetchingNextPage}
            onMore={() => void list.fetchNextPage()}
          />
        </>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.code ?? 'coupon'}?`}
        description="The code stops working at once, even in carts that already hold it. Orders that used it keep their discount."
        confirmLabel="Delete coupon"
        busy={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  )
}

export function CouponList() {
  return (
    <PlanGate>
      <Rows />
    </PlanGate>
  )
}
