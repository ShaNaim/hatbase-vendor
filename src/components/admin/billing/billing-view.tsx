'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { staff } from '@/features/admin/client'
import {
  buyAddonConfirmation,
  cancelAddonConfirmation,
  cancelConfirmation,
  changeKind,
  changePlanConfirmation,
  comparePlans,
  entitlementText,
  groupEntitlements,
  INVOICE_REASON,
  INVOICE_STATUS,
  periodLine,
  priceFor,
  priceText,
  resumeConfirmation,
  statusWord,
  subscribeConfirmation,
  subscriptionNotes,
  usageMeters,
  type Confirmation,
} from '@/features/admin/billing'
import { useAddons, useInvoices, usePlans, useSubscription } from '@/features/admin/billing-queries'
import { useEntitlements, usePermissions, useStaffMutation, useUsage } from '@/features/admin/hooks'
import type {
  AddonOffer,
  AddonPurchase,
  BillingPlan,
  PlanPrice,
  Subscription,
} from '@/features/admin/types'
import { formatBdt, formatDate } from '@/lib/format'
import { Badge, EmptyState, ErrorPanel, LoadMore, Loading, Notice, PageHeader, Select } from '../ui'
import { ConfirmationDialog } from './confirmation'
import { UsageMeter } from './usage-meter'

function Section({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

export function BillingView() {
  const { can } = usePermissions()
  const writable = can('billing:write')
  const subscription = useSubscription()
  const plans = usePlans()
  const addons = useAddons()
  const [pending, setPending] = useState<Confirmation | null>(null)
  const send = useStaffMutation({
    mutationFn: (c: Confirmation) =>
      staff.request(
        c.request.method,
        c.request.path,
        c.request.body === undefined ? {} : { body: c.request.body },
      ),
    success: (_d, c) => c.done,
    invalidate: [['billing'], ['usage'], ['entitlements'], ['me']],
    onSuccess: () => setPending(null),
    onError: () => setPending(null),
  })
  const sub = subscription.data?.current ?? null

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Billing"
        description="Your plan, what you have used, add-ons and the invoices Haatbase has sent you."
      />
      {!writable ? (
        <Notice className="mb-5">
          Your role can see billing but not change it. Ask the owner to change the plan.
        </Notice>
      ) : null}

      <Section id="plan" title="Subscription">
        {subscription.isError ? (
          <ErrorPanel error={subscription.error} onRetry={() => void subscription.refetch()} />
        ) : subscription.isPending ? (
          <Loading />
        ) : (
          <SubscriptionCard
            current={sub}
            latestEnded={subscription.data.latestEnded}
            billingState={subscription.data.billingState}
            writable={writable}
            onAsk={setPending}
          />
        )}
      </Section>

      <UsageSection />
      <FeaturesSection />

      <Section id="plans" title="Plans">
        {plans.isError ? (
          <ErrorPanel error={plans.error} onRetry={() => void plans.refetch()} />
        ) : plans.isPending || subscription.isPending ? (
          <Loading />
        ) : (
          <PlansGrid plans={plans.data} sub={sub} writable={writable} onAsk={setPending} />
        )}
      </Section>

      <Section id="addons" title="Add-ons">
        {addons.isError ? (
          <ErrorPanel error={addons.error} onRetry={() => void addons.refetch()} />
        ) : addons.isPending ? (
          <Loading />
        ) : (
          <AddonsView data={addons.data} sub={sub} writable={writable} onAsk={setPending} />
        )}
      </Section>

      <InvoicesSection />

      <ConfirmationDialog
        confirmation={pending}
        busy={send.isPending}
        onConfirm={(c) => send.mutate(c)}
        onClose={() => setPending(null)}
      />
    </div>
  )
}

function SubscriptionCard({
  current,
  latestEnded,
  billingState,
  writable,
  onAsk,
}: {
  current: Subscription | null
  latestEnded: Subscription | null
  billingState: 'ok' | 'over_limit' | 'read_only'
  writable: boolean
  onAsk: (c: Confirmation) => void
}) {
  const shown = current ?? latestEnded
  const notes = subscriptionNotes(current, billingState)
  const canCancel =
    current &&
    !current.cancelAtPeriodEnd &&
    ['trialing', 'active', 'past_due'].includes(current.status)
  return (
    <div className="rounded-md border-2 border-border p-4">
      {shown ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-2xl font-bold" data-testid="plan-name">
              {shown.plan.name}
            </p>
            <Badge
              tone={
                shown.status === 'active' || shown.status === 'trialing'
                  ? 'good'
                  : shown.status === 'past_due'
                    ? 'bad'
                    : 'quiet'
              }
            >
              {statusWord(shown.status)}
            </Badge>
          </div>
          <p className="mt-1">{priceText(shown.price)}</p>
          <p className="text-muted-foreground">{periodLine(shown)}</p>
        </>
      ) : (
        <p className="text-lg font-bold">No subscription yet</p>
      )}
      {notes.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {notes.map((n) => (
            <li
              key={n.text}
              role={n.tone === 'bad' ? 'alert' : undefined}
              className={`rounded-md border-2 p-3 ${n.tone === 'bad' ? 'border-destructive font-semibold' : n.tone === 'warn' ? 'border-primary' : 'border-border'}`}
            >
              {n.text}
            </li>
          ))}
        </ul>
      ) : null}
      {writable && current ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {current.cancelAtPeriodEnd ? (
            <Button type="button" onClick={() => onAsk(resumeConfirmation(current))}>
              Keep my subscription
            </Button>
          ) : canCancel ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => onAsk(cancelConfirmation(current))}
            >
              Cancel at the end of the period
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function UsageSection() {
  const usage = useUsage()
  const meters = useMemo(() => (usage.data ? usageMeters(usage.data.data) : []), [usage.data])
  return (
    <Section id="usage" title="Usage">
      {usage.isError ? (
        <ErrorPanel error={usage.error} onRetry={() => void usage.refetch()} />
      ) : usage.isPending ? (
        <Loading />
      ) : meters.length === 0 ? (
        <p className="text-muted-foreground">Nothing is counted for your plan.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {meters.map((m) => (
            <UsageMeter key={m.key} meter={m} />
          ))}
        </ul>
      )}
    </Section>
  )
}

function FeaturesSection() {
  const { data, isError, error, isPending, refetch } = useEntitlements()
  const groups = useMemo(() => groupEntitlements(data ?? []), [data])
  return (
    <Section id="features" title="What your plan includes">
      {isError ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      ) : isPending ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.category}>
              <h3 className="font-bold">{g.label}</h3>
              <dl className="mt-1 divide-y divide-border rounded-md border-2 border-border">
                {g.items.map((e) => (
                  <div key={e.key} className="flex flex-wrap justify-between gap-x-4 px-3 py-2">
                    <dt>{e.name}</dt>
                    <dd className="font-semibold">
                      {entitlementText(e)}
                      {e.source === 'addon' ? ' (add-on)' : ''}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

function PlansGrid({
  plans,
  sub,
  writable,
  onAsk,
}: {
  plans: BillingPlan[]
  sub: Subscription | null
  writable: boolean
  onAsk: (c: Confirmation) => void
}) {
  const [interval, setInterval] = useState<PlanPrice['interval']>(sub?.price.interval ?? 'month')
  const currentPlan = plans.find((p) => p.isCurrent) ?? plans.find((p) => p.slug === sub?.plan.slug)
  return (
    <div>
      <div className="mb-4 max-w-xs">
        <label htmlFor="plan-interval" className="font-semibold">
          Pay by
        </label>
        <Select
          id="plan-interval"
          value={interval}
          onChange={(e) => setInterval(e.target.value as PlanPrice['interval'])}
        >
          <option value="month">The month</option>
          <option value="year">The year</option>
        </Select>
      </div>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const price = priceFor(plan, interval)
          const kind = sub && price ? changeKind(sub, plan, price) : null
          const diff =
            currentPlan && !plan.isCurrent
              ? comparePlans(currentPlan.entitlements, plan.entitlements)
              : []
          const action: Confirmation | null = !price
            ? null
            : sub
              ? changePlanConfirmation({ subscription: sub, currentPlan, target: plan, interval })
              : subscribeConfirmation(plan, interval)
          return (
            <li
              key={plan.slug}
              data-testid="plan"
              className={`flex min-w-0 flex-col break-words rounded-md border-2 p-4 ${plan.isCurrent ? 'border-accent' : 'border-border'}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold">{plan.name}</h3>
                {plan.isCurrent ? <Badge tone="good">Your plan</Badge> : null}
                {plan.badge ? <Badge>{plan.badge}</Badge> : null}
              </div>
              {plan.description ? (
                <p className="mt-1 text-muted-foreground">{plan.description}</p>
              ) : null}
              <p className="mt-2 text-xl font-bold">
                {price ? priceText(price) : 'Not sold this way'}
              </p>
              {plan.setupFee > 0 ? (
                <p className="text-sm text-muted-foreground">
                  Setup fee {formatBdt(plan.setupFee, 'en')}
                </p>
              ) : null}
              {diff.length > 0 ? (
                <div className="mt-3">
                  <p className="text-sm font-semibold">Compared with your plan</p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {diff.map((d) => (
                      <li key={d.key}>
                        <span className="font-semibold">{d.name}:</span> {d.from} becomes {d.to}
                        {d.kind === 'lose' || d.kind === 'less' ? ' (less)' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-auto pt-4">
                {writable && action ? (
                  <Button
                    type="button"
                    variant={kind === 'downgrade' ? 'outline' : 'default'}
                    className="h-auto max-w-full whitespace-normal text-left"
                    onClick={() => onAsk(action)}
                  >
                    {sub
                      ? kind === 'downgrade'
                        ? 'Move down to '
                        : 'Change to '
                      : 'Subscribe to '}
                    {plan.name}
                    {sub && plan.isCurrent
                      ? ` (${interval === 'year' ? 'yearly' : 'monthly'})`
                      : ''}
                  </Button>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function AddonsView({
  data,
  sub,
  writable,
  onAsk,
}: {
  data: {
    catalogue: AddonOffer[]
    purchased: AddonPurchase[]
  }
  sub: Subscription | null
  writable: boolean
  onAsk: (c: Confirmation) => void
}) {
  const live = data.purchased.filter(
    (a) => a.status !== 'cancelled' || (a.endsAt && new Date(a.endsAt) > new Date()),
  )
  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-bold">Your add-ons</h3>
        {live.length === 0 ? (
          <p className="mt-1 text-muted-foreground">You have no add-ons.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-md border-2 border-border">
            {live.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-3 p-3"
                data-testid="addon-purchase"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {a.name}
                    {a.quantity > 1 ? ` × ${a.quantity}` : ''}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatBdt(a.unitPrice * a.quantity, 'en')}
                    {a.billing === 'monthly' ? ' a month' : ', once'}
                    {a.endsAt ? ` · ends ${formatDate(a.endsAt, 'en')}` : ''}
                  </p>
                </div>
                <Badge
                  tone={
                    a.status === 'active'
                      ? 'good'
                      : a.status === 'pending_payment'
                        ? 'warn'
                        : 'quiet'
                  }
                >
                  {a.status === 'pending_payment'
                    ? 'Waiting for payment'
                    : a.status === 'active'
                      ? 'Active'
                      : 'Ending'}
                </Badge>
                {writable && a.status !== 'cancelled' ? (
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Cancel ${a.name}`}
                    onClick={() => onAsk(cancelAddonConfirmation(a, sub))}
                  >
                    Cancel
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="font-bold">Available add-ons</h3>
        {data.catalogue.length === 0 ? (
          <p className="mt-1 text-muted-foreground">There are no add-ons to buy right now.</p>
        ) : (
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {data.catalogue.map((o) => (
              <li
                key={o.key}
                className="rounded-md border-2 border-border p-3"
                data-testid="addon-offer"
              >
                <p className="font-semibold">{o.name}</p>
                <p className="text-sm text-muted-foreground">{o.description}</p>
                <p className="mt-1 font-semibold">
                  {formatBdt(o.price, 'en')}
                  {o.billing === 'monthly' ? ' a month' : ', once'}
                </p>
                {writable ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-2"
                    aria-label={`Buy ${o.name}`}
                    onClick={() => onAsk(buyAddonConfirmation(o))}
                  >
                    Buy
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function InvoicesSection() {
  const invoices = useInvoices()
  const rows = invoices.data?.pages.flatMap((p) => p.data) ?? []
  return (
    <Section id="invoices" title="Invoices">
      {invoices.isError ? (
        <ErrorPanel error={invoices.error} onRetry={() => void invoices.refetch()} />
      ) : invoices.isPending ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState title="No invoices yet" />
      ) : (
        <>
          <ul className="divide-y divide-border rounded-md border-2 border-border">
            {rows.map((inv) => {
              const status = INVOICE_STATUS[inv.status] ?? {
                word: inv.status,
                tone: 'quiet' as const,
              }
              return (
                <li
                  key={inv.id}
                  data-testid="invoice"
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/billing/invoices/${inv.id}`} className="font-bold">
                      {inv.number}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {INVOICE_REASON[inv.reason] ?? inv.reason} · {formatDate(inv.createdAt, 'en')}
                    </p>
                  </div>
                  <Badge tone={status.tone}>{status.word}</Badge>
                  <span className="font-semibold">{formatBdt(inv.total, 'en')}</span>
                </li>
              )
            })}
          </ul>
          <LoadMore
            shown={rows.length}
            hasMore={!!invoices.hasNextPage}
            loading={invoices.isFetchingNextPage}
            onMore={() => void invoices.fetchNextPage()}
            noun="invoices"
          />
        </>
      )}
    </Section>
  )
}
