'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { staff } from '@/features/admin/client'
import { changeTone, formatChange, todayPoint, usageHighlights } from '@/features/admin/dashboard'
import { useEntitlements, useKey, usePermissions, useUrlFilters } from '@/features/admin/hooks'
import { describeError } from '@/features/admin/errors'
import type {
  Announcement,
  OrderRow,
  ProductRow,
  Sales,
  Summary,
  TopProducts,
  UsageAnswer,
} from '@/features/admin/types'
import { formatBdt, formatDateTime } from '@/lib/format'
import { Badge, ErrorPanel, Loading, Notice } from '../ui'
import { SalesChart } from './sales-chart'
import { LiveModeCard, SetupChecklist } from './setup-widgets'

const RANGES = ['7d', '30d'] as const
const FILTERS = ['range'] as const

function Section({
  id,
  title,
  children,
  className,
}: {
  id: string
  title: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section aria-labelledby={id} className={className}>
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** An analytics answer the plan or the role does not allow becomes a quiet note, not an error. */
function Gated({ error, what }: { error: unknown; what: string }) {
  const p = describeError(error)
  if (p.kind === 'feature' || p.kind === 'permission')
    return (
      <Notice>
        {what}: {p.kind === 'feature' ? 'not part of your plan.' : 'your role cannot see this.'}
      </Notice>
    )
  return <ErrorPanel error={error} />
}

function Stat({
  label,
  value,
  change,
  note,
}: {
  label: string
  value: string
  change?: number | null | undefined
  note?: string
}) {
  const tone = changeTone(change)
  const text = formatChange(change)
  return (
    <div className="rounded-md border-2 border-border bg-surface p-4">
      <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
      <dd
        className="mt-1 text-2xl font-bold"
        data-testid={`stat-${label.toLowerCase().replace(/\W+/g, '-')}`}
      >
        {value}
      </dd>
      {text ? (
        <dd className="text-sm font-semibold">
          <span aria-hidden="true">{tone === 'up' ? '▲ ' : tone === 'down' ? '▼ ' : ''}</span>
          {text}
          <span className="sr-only">
            {tone === 'up' ? ' up' : tone === 'down' ? ' down' : ''} compared with the period before
          </span>
        </dd>
      ) : null}
      {note ? <dd className="text-xs text-muted-foreground">{note}</dd> : null}
    </div>
  )
}

export function Dashboard() {
  const key = useKey()
  const { can } = usePermissions()
  const { plan } = useEntitlements()
  const [{ range: rangeParam }, setFilters] = useUrlFilters(FILTERS)
  const range = (RANGES as readonly string[]).includes(rangeParam) ? rangeParam : '7d'
  const analytics = can('analytics:read')

  const summary = useQuery({
    queryKey: key('dashboard', 'summary', range),
    queryFn: async () => (await staff.get<{ data: Summary }>('analytics/summary', { range })).data,
    enabled: analytics,
  })
  const sales = useQuery({
    queryKey: key('dashboard', 'sales', range),
    queryFn: async () =>
      (await staff.get<{ data: Sales }>('analytics/sales', { range, interval: 'day' })).data,
    enabled: analytics,
  })
  const orders = useQuery({
    queryKey: key('dashboard', 'orders'),
    queryFn: async () => (await staff.get<{ data: OrderRow[] }>('orders', { limit: 5 })).data,
    enabled: can('orders:read'),
  })
  const lowStock = useQuery({
    queryKey: key('dashboard', 'low-stock'),
    queryFn: async () =>
      (await staff.get<{ data: ProductRow[] }>('products', { lowStock: 'true', limit: 8 })).data,
    enabled: can('products:read'),
  })
  const announcements = useQuery({
    queryKey: key('dashboard', 'announcements'),
    queryFn: async () => (await staff.get<{ data: Announcement[] }>('announcements')).data,
  })
  const usage = useQuery({
    queryKey: key('usage'),
    queryFn: () => staff.get<UsageAnswer>('usage'),
  })
  const advanced = plan.analyticsLevel === 'advanced'
  const top = useQuery({
    queryKey: key('dashboard', 'top', range),
    queryFn: async () =>
      (await staff.get<{ data: TopProducts }>('analytics/top-products', { range, limit: 5 })).data,
    enabled: analytics && advanced,
  })

  const today = sales.data ? todayPoint(sales.data.series) : undefined
  const t = summary.data

  return (
    <div className="space-y-10">
      {announcements.data && announcements.data.length > 0 ? (
        <section aria-label="Announcements from Haatbase" className="space-y-2">
          {announcements.data.map((a) => (
            <div
              key={a.id}
              className={`rounded-md border-2 p-3 ${a.severity === 'critical' || a.severity === 'warning' ? 'border-primary' : 'border-accent'}`}
            >
              <p className="font-bold">
                {a.severity === 'critical'
                  ? 'Important: '
                  : a.severity === 'warning'
                    ? 'Notice: '
                    : ''}
                {a.title}
              </p>
              <p className="whitespace-pre-line">{a.body}</p>
            </div>
          ))}
        </section>
      ) : null}

      <SetupChecklist />

      <Section id="today" title="Today">
        {!analytics ? (
          <Notice>Your role cannot see sales figures.</Notice>
        ) : sales.isError ? (
          <Gated error={sales.error} what="Today's figures" />
        ) : sales.isPending ? (
          <Loading />
        ) : (
          <dl className="grid grid-cols-2 gap-3 sm:max-w-lg">
            <Stat label="Orders today" value={String(today?.ordersCount ?? 0)} />
            <Stat
              label="Revenue today"
              value={formatBdt(today?.revenue ?? 0, 'en')}
              note="Updated about once an hour."
            />
          </dl>
        )}
      </Section>

      <Section id="period" title="Sales">
        {!analytics ? null : (
          <>
            <div role="group" aria-label="Period" className="mb-4 flex flex-wrap gap-2">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={range === r}
                  onClick={() => setFilters({ range: r === '7d' ? '' : r })}
                  className="min-h-11 rounded-md border-2 border-accent px-4 font-semibold aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                >
                  {r === '7d' ? 'Last 7 days' : 'Last 30 days'}
                </button>
              ))}
            </div>
            {summary.isError ? (
              <Gated error={summary.error} what="The summary" />
            ) : summary.isPending ? (
              <Loading />
            ) : t ? (
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat
                  label="Orders"
                  value={String(t.totals.ordersCount)}
                  change={t.changePct.ordersCount}
                />
                <Stat
                  label="Revenue"
                  value={formatBdt(t.totals.revenue, 'en')}
                  change={t.changePct.revenue}
                />
                <Stat
                  label="Average order"
                  value={formatBdt(Math.round(t.totals.averageOrderValue), 'en')}
                  change={t.changePct.averageOrderValue}
                />
                <Stat
                  label="New customers"
                  value={String(t.totals.newCustomers)}
                  change={t.changePct.newCustomers}
                />
              </dl>
            ) : null}
            <div className="mt-6">
              {sales.isError ? (
                <Gated error={sales.error} what="The chart" />
              ) : sales.data ? (
                <SalesChart series={sales.data.series} />
              ) : (
                <Loading />
              )}
            </div>
          </>
        )}
      </Section>

      <div className="grid gap-10 xl:grid-cols-2">
        <Section id="recent" title="Recent orders">
          {!can('orders:read') ? (
            <Notice>Your role cannot see orders.</Notice>
          ) : orders.isError ? (
            <ErrorPanel error={orders.error} onRetry={() => void orders.refetch()} />
          ) : orders.isPending ? (
            <Loading />
          ) : orders.data.length === 0 ? (
            <p className="text-muted-foreground">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border-2 border-border">
              {orders.data.map((o) => (
                <li
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3"
                >
                  <div className="min-w-0">
                    <Link href={`/admin/orders/${o.id}`} className="font-bold">
                      Order #{o.number}
                    </Link>
                    <p className="truncate text-sm text-muted-foreground">
                      {o.customer.name} · {formatDateTime(o.placedAt, 'en')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge>{o.status}</Badge>
                    <span className="font-semibold">{formatBdt(o.grandTotal, 'en')}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="low" title="Low stock">
          {!can('products:read') ? (
            <Notice>Your role cannot see products.</Notice>
          ) : lowStock.isError ? (
            <ErrorPanel error={lowStock.error} onRetry={() => void lowStock.refetch()} />
          ) : lowStock.isPending ? (
            <Loading />
          ) : lowStock.data.length === 0 ? (
            <p className="text-muted-foreground">Nothing is running low.</p>
          ) : (
            <>
              <ul className="divide-y divide-border rounded-md border-2 border-border">
                {lowStock.data.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 p-3">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="min-w-0 truncate font-semibold"
                    >
                      {p.title}
                    </Link>
                    <Badge tone="warn">{p.totalStock} left</Badge>
                  </li>
                ))}
              </ul>
              <p className="mt-2">
                <Link href="/admin/products?lowStock=true">See all low-stock products</Link>
              </p>
            </>
          )}
        </Section>
      </div>

      {analytics && advanced ? (
        <Section id="top" title="Best sellers">
          {top.isError ? (
            <Gated error={top.error} what="Best sellers" />
          ) : top.isPending ? (
            <Loading />
          ) : top.data.byRevenue.length === 0 ? (
            <p className="text-muted-foreground">No sales in this period.</p>
          ) : (
            <ol className="list-decimal space-y-1 pl-6">
              {top.data.byRevenue.map((p) => (
                <li key={p.productId}>
                  <span className="font-semibold">{p.title}</span>: {formatBdt(p.revenue, 'en')},{' '}
                  {p.quantity} sold
                </li>
              ))}
            </ol>
          )}
        </Section>
      ) : null}

      <LiveModeCard />

      <Section id="plan" title="Plan usage">
        {usage.isError ? (
          <ErrorPanel error={usage.error} onRetry={() => void usage.refetch()} />
        ) : usage.isPending ? (
          <Loading />
        ) : (
          <>
            {usage.data.billingState !== 'ok' ? (
              <Notice className="mb-3">
                {usage.data.billingState === 'read_only'
                  ? 'The store is read-only: its subscription has ended.'
                  : 'Something is used beyond your plan, so creating more is blocked.'}
              </Notice>
            ) : null}
            <ul className="grid gap-3 sm:grid-cols-2">
              {usageHighlights(usage.data.data).map((r) => (
                <li key={r.key} className="rounded-md border-2 border-border p-3">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">{r.name}</span>
                    <span>
                      {r.used} of {r.limit}
                      {r.unit === 'gb' ? ' GB' : ''}
                    </span>
                  </div>
                  <progress
                    className="mt-2 h-3 w-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-surface [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-accent"
                    value={r.ratio}
                    max={1}
                    aria-label={`${r.name} used`}
                  />
                </li>
              ))}
            </ul>
            {can('billing:read') ? (
              <p className="mt-3">
                <Link href="/admin/billing">See your plan and billing</Link>
              </p>
            ) : null}
          </>
        )}
      </Section>
    </div>
  )
}
