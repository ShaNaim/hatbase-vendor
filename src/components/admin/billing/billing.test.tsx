// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { GROWTH, OFFER, PURCHASE, SCALE, STARTER, subscription } from '@/test/billing-fixtures'
import { settingsMe } from '@/test/settings-fixtures'
import { BillingView } from './billing-view'
import { UsageMeter } from './usage-meter'
import { usageMeter } from '@/features/admin/billing'
import { render } from '@testing-library/react'

vi.mock('next/navigation', async () => (await import('@/test/nav-mock')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

const invoice = {
  id: '9a1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5c',
  number: 'INV-000001',
  status: 'paid',
  reason: 'renewal',
  total: 200000,
  createdAt: '2026-12-01T00:00:00.000Z',
}

function routes(permissions: string[], sub = subscription()) {
  return {
    ...settingsMe(permissions),
    'GET /admin/api/billing/subscription': () => ({
      body: { data: { current: sub, latestEnded: null, billingState: 'ok' } },
    }),
    'GET /admin/api/billing/plans': () => ({ body: { data: [GROWTH, STARTER, SCALE] } }),
    'GET /admin/api/billing/addons': () => ({
      body: { data: { catalogue: [OFFER], purchased: [PURCHASE] } },
    }),
    'GET /admin/api/billing/invoices': () => ({
      body: { data: [invoice], pageInfo: { nextCursor: null, hasMore: false } },
    }),
    'GET /admin/api/usage': () => ({
      body: {
        billingState: 'ok',
        data: [
          {
            key: 'products.max',
            name: 'Products',
            category: 'catalog_media',
            type: 'limit',
            unit: null,
            limit: 50,
            used: 45,
            remaining: 5,
            tracked: true,
          },
        ],
      },
    }),
  }
}

const writes = (calls: { method: string }[]) => calls.filter((c) => c.method !== 'GET')

describe('BillingView', () => {
  it('shows the plan, the meters as text, the plans side by side and the invoices', async () => {
    mockStaffApi(routes(['billing:read', 'billing:write']))
    renderAdmin(<BillingView />)
    expect(await screen.findByTestId('plan-name')).toHaveTextContent('Growth')
    expect(await screen.findByText('45 of 50')).toBeInTheDocument()
    expect(screen.getByText('Near the limit')).toBeInTheDocument()
    expect(await screen.findAllByTestId('plan')).toHaveLength(3)
    expect(await screen.findByText('INV-000001')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'INV-000001' })).toHaveAttribute(
      'href',
      `/admin/billing/invoices/${invoice.id}`,
    )
  })

  it('opens a confirmation that says what will happen, and cancelling sends nothing', async () => {
    const calls = mockStaffApi(routes(['billing:read', 'billing:write']))
    renderAdmin(<BillingView />)
    await userEvent.click(await screen.findByRole('button', { name: 'Move down to Starter' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/changes to Starter on 1 Jan 2027/)).toBeInTheDocument()
    expect(within(dialog).getByText(/you lose or get less of/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['Cancel at the end of the period', /Cancel on 1 Jan 2027/],
    ['Buy Extra staff seat', /Buy for ৳300/],
    ['Cancel Extra staff seat', /Cancel the add-on/],
  ])('%s asks first and sends nothing until confirmed', async (button, confirm) => {
    const calls = mockStaffApi(routes(['billing:read', 'billing:write']))
    renderAdmin(<BillingView />)
    await userEvent.click(await screen.findByRole('button', { name: button }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: confirm })).toBeInTheDocument()
    expect(writes(calls)).toEqual([])
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(writes(calls)).toEqual([])
  })

  it('sends the described request once, only when the confirm button is pressed', async () => {
    const calls = mockStaffApi({
      ...routes(['billing:read', 'billing:write'], subscription({ cancelAtPeriodEnd: true })),
      'POST /admin/api/billing/subscription/resume': () => ({ body: { data: subscription() } }),
    })
    renderAdmin(<BillingView />)
    await userEvent.click(await screen.findByRole('button', { name: 'Keep my subscription' }))
    const dialog = await screen.findByRole('dialog')
    expect(writes(calls)).toEqual([])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep my subscription' }))
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    expect(writes(calls)[0]).toMatchObject({
      method: 'POST',
      path: '/admin/api/billing/subscription/resume',
    })
  })

  it('offers no way to change anything without billing:write', async () => {
    mockStaffApi(routes(['billing:read']))
    renderAdmin(<BillingView />)
    await screen.findByTestId('plan-name')
    await screen.findAllByTestId('plan')
    expect(screen.getByText(/can see billing but not change it/)).toBeInTheDocument()
    for (const name of [/Move down|Change to|Subscribe to/, /^Buy/, /^Cancel/, /Keep my/])
      expect(screen.queryByRole('button', { name })).toBeNull()
  })

  it('offers Subscribe when there is no current subscription', async () => {
    mockStaffApi({
      ...routes(['billing:read', 'billing:write']),
      'GET /admin/api/billing/subscription': () => ({
        body: {
          data: {
            current: null,
            latestEnded: subscription({ status: 'cancelled', endedAt: '2026-12-05T00:00:00.000Z' }),
            billingState: 'read_only',
          },
        },
      }),
    })
    renderAdmin(<BillingView />)
    expect(await screen.findByText(/The store is read-only/)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Subscribe to Scale' })).toBeInTheDocument()
  })
})

describe('UsageMeter', () => {
  const row = (used: number) => ({
    key: 'k',
    name: 'Products',
    category: 'catalog_media' as const,
    type: 'limit' as const,
    unit: null,
    limit: 10,
    used,
    remaining: 10 - used,
    tracked: true,
  })
  it.each([
    [3, 'ok', ''],
    [8, 'near', 'Near the limit'],
    [10, 'full', 'At the limit'],
    [12, 'over', 'Over the limit by 2'],
  ])('shows %s used as %s in words', (used, state, words) => {
    render(
      <ul>
        <UsageMeter meter={usageMeter(row(used))} />
      </ul>,
    )
    expect(screen.getByTestId('usage-meter')).toHaveAttribute('data-state', state)
    expect(screen.getByText(`${used} of 10`)).toBeInTheDocument()
    if (words) expect(screen.getByText(words)).toBeInTheDocument()
    const meter = screen.getByRole('meter')
    expect(meter).toHaveAttribute('aria-valuetext', expect.stringContaining(`${used} of 10`))
  })
})
