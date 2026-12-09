// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CustomerDetailView } from './customer-detail'
import { CustomerList } from './customer-list'
import { mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { meRoute, orderRow } from '@/test/order-fixtures'

vi.mock('next/navigation', async () => (await import('@/test/admin-utils')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

const CID = '22222222-2222-4222-8222-222222222222'
const customer = (over = {}) => ({
  id: CID,
  email: 'rahim@example.com',
  phone: '+8801712345678',
  name: 'Rahim Uddin',
  emailVerified: true,
  phoneVerified: false,
  acceptsMarketing: false,
  whatsappOptIn: true,
  locale: 'en',
  createdAt: '2026-11-01T00:00:00.000Z',
  status: 'active',
  tags: ['vip'],
  note: null,
  whatsappOptInAt: null,
  whatsappOptOutAt: null,
  ordersCount: 2,
  totalSpent: 250_000,
  updatedAt: '2026-11-01T00:00:00.000Z',
  addresses: [
    {
      id: 'a1',
      label: 'Home',
      name: 'Rahim Uddin',
      phone: '+8801712345678',
      line1: 'House 12',
      line2: null,
      area: 'Dhanmondi',
      district: 'Dhaka',
      division: null,
      postalCode: '1205',
      country: 'BD',
      isDefault: true,
      createdAt: '',
      updatedAt: '',
    },
  ],
  ...over,
})

describe('CustomerList', () => {
  it('lists customers with orders and spend, and links to the detail page', async () => {
    mockStaffApi({
      ...meRoute(),
      'GET /admin/api/customers': () => ({
        body: {
          data: [
            customer(),
            customer({
              id: 'x',
              name: 'Karim',
              status: 'disabled',
              ordersCount: 1,
              totalSpent: 5_000,
            }),
          ],
          pageInfo: { nextCursor: null, hasMore: false },
        },
      }),
    })
    renderAdmin(<CustomerList />)
    const rows = await screen.findAllByTestId('customer-row')
    expect(within(rows[0]!).getByRole('link', { name: 'Rahim Uddin' })).toHaveAttribute(
      'href',
      `/admin/customers/${CID}`,
    )
    expect(within(rows[0]!).getByText('৳2,500')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Disabled')).toBeInTheDocument()
  })
})

describe('CustomerDetailView', () => {
  function setup(extra = {}, perms?: string[]) {
    return mockStaffApi({
      ...meRoute(perms),
      [`GET /admin/api/customers/${CID}`]: () => ({ body: { data: customer(extra) } }),
      [`GET /admin/api/customers/${CID}/orders`]: () => ({
        body: { data: [orderRow(1)], pageInfo: { nextCursor: null, hasMore: false } },
      }),
      [`PATCH /admin/api/customers/${CID}`]: () => ({ body: { data: customer() } }),
    })
  }

  it('shows addresses and the order history with links', async () => {
    setup()
    renderAdmin(<CustomerDetailView id={CID} />)
    expect(
      await screen.findByRole('heading', { name: 'Rahim Uddin', level: 1 }),
    ).toBeInTheDocument()
    expect(await screen.findByTestId('customer-address')).toHaveTextContent('House 12')
    const link = await screen.findByRole('link', { name: 'Order #1001' })
    expect(link).toHaveAttribute('href', '/admin/orders/00000000-0000-4000-8000-000000000001')
  })

  it('saves tags and a note without asking', async () => {
    const calls = setup()
    const user = userEvent.setup()
    renderAdmin(<CustomerDetailView id={CID} />)
    const note = await screen.findByLabelText(/Private note/)
    await user.type(note, 'Prefers evening calls')
    await user.click(screen.getByRole('button', { name: 'Save customer' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({
      tags: ['vip'],
      note: 'Prefers evening calls',
      status: 'active',
    })
  })

  it('asks before disabling and sends nothing until confirmed', async () => {
    const calls = setup()
    const user = userEvent.setup()
    renderAdmin(<CustomerDetailView id={CID} />)
    await user.selectOptions(await screen.findByLabelText('Account'), 'disabled')
    await user.click(screen.getByRole('button', { name: 'Save customer' }))
    const dialog = await screen.findByRole('dialog')
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: 'Disable customer' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ status: 'disabled' })
  })

  it('enabling again needs no confirmation', async () => {
    const calls = setup({ status: 'disabled' })
    const user = userEvent.setup()
    renderAdmin(<CustomerDetailView id={CID} />)
    await user.selectOptions(await screen.findByLabelText('Account'), 'active')
    await user.click(screen.getByRole('button', { name: 'Save customer' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('is read-only without customers:write', async () => {
    setup({}, ['customers:read', 'orders:read'])
    renderAdmin(<CustomerDetailView id={CID} />)
    await screen.findByText('Your role cannot change customers.')
    expect(screen.getByRole('button', { name: 'Save customer' })).toBeDisabled()
    expect(screen.getByLabelText('Name *')).toBeDisabled()
  })

  it('focuses the first error and sends nothing for an empty name', async () => {
    const calls = setup()
    const user = userEvent.setup()
    renderAdmin(<CustomerDetailView id={CID} />)
    const name = await screen.findByLabelText('Name *')
    await user.clear(name)
    await user.click(screen.getByRole('button', { name: 'Save customer' }))
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
  })
})
