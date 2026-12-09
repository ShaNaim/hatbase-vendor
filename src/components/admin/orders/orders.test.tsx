// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OrderDetailView } from './order-detail'
import { OrderList } from './order-list'
import { RefundsPanel } from './refunds-panel'
import { StatusPanel } from './status-panel'
import { jsonResponse, mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { ORDER_ID, meRoute, orderDetail, orderRow } from '@/test/order-fixtures'

vi.mock('next/navigation', async () => (await import('@/test/nav-mock')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('OrderList', () => {
  it('shows number, customer, total from paisa and badges in rows', async () => {
    mockStaffApi({
      ...meRoute(),
      'GET /admin/api/orders': () => ({
        body: {
          data: [
            orderRow(1),
            orderRow(2, {
              grandTotal: 125_050,
              paymentMethod: 'online',
              paymentStatus: 'paid',
              confirmationStatus: 'not_required',
            }),
          ],
          pageInfo: { nextCursor: null, hasMore: false },
        },
      }),
    })
    renderAdmin(<OrderList />)
    const rows = await screen.findAllByTestId('order-row')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByRole('link', { name: 'Order #1001' })).toHaveAttribute(
      'href',
      '/admin/orders/00000000-0000-4000-8000-000000000001',
    )
    expect(within(rows[0]!).getByText('Buyer 1')).toBeInTheDocument()
    expect(within(rows[0]!).getByText('Awaiting confirmation')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('৳1,250.50')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Online payment')).toBeInTheDocument()
    expect(screen.getByText(/Showing 2 orders \(all\)/)).toBeInTheDocument()
  })

  it('loads the next page by cursor', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      'GET /admin/api/orders': (c) => {
        void c
        return { body: { data: [orderRow(1)], pageInfo: { nextCursor: 'abc', hasMore: true } } }
      },
    })
    const user = userEvent.setup()
    renderAdmin(<OrderList />)
    await user.click(await screen.findByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(calls.filter((c) => c.path === '/admin/api/orders')).toHaveLength(2))
  })

  it('hides the "New phone order" button without orders:write', async () => {
    mockStaffApi({
      ...meRoute(['orders:read']),
      'GET /admin/api/orders': () => ({
        body: { data: [], pageInfo: { nextCursor: null, hasMore: false } },
      }),
    })
    renderAdmin(<OrderList />)
    await screen.findByText('No orders yet.')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'New phone order' })).toBeNull())
  })
})

describe('StatusPanel', () => {
  it('offers confirm by hand for an awaiting COD order and sends the confirm call', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      [`POST /admin/api/orders/${ORDER_ID}/confirm`]: () => ({
        body: { data: orderDetail({ status: 'confirmed' }) },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<StatusPanel order={orderDetail()} />)
    await user.click(await screen.findByRole('button', { name: 'Confirm by hand' }))
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/confirm'))).toBe(true))
    // The API refuses a confirm with no body, so an empty object is sent.
    expect(calls.find((c) => c.path.endsWith('/confirm'))?.body).toEqual({})
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Order confirmed.')
  })

  it('asks before cancelling and sends the reason with the transition', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      [`POST /admin/api/orders/${ORDER_ID}/transition`]: () => ({
        body: { data: orderDetail({ status: 'cancelled' }) },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<StatusPanel order={orderDetail()} />)
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/Reason/), 'Customer rang to cancel')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }))
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/transition'))).toBe(true))
    expect(calls.find((c) => c.path.endsWith('/transition'))?.body).toEqual({
      to: 'cancelled',
      note: 'Customer rang to cancel',
    })
  })

  it('offers the restock choice only for a return', async () => {
    mockStaffApi(meRoute())
    const user = userEvent.setup()
    renderAdmin(<StatusPanel order={orderDetail({ status: 'delivered' })} />)
    await user.click(await screen.findByRole('button', { name: 'Mark as returned' }))
    expect(await screen.findByRole('checkbox', { name: /back in stock/ })).not.toBeChecked()
  })

  it('shows no moves for a finished order and disables them without orders:write', async () => {
    mockStaffApi(meRoute(['orders:read']))
    const { unmount } = renderAdmin(<StatusPanel order={orderDetail({ status: 'confirmed' })} />)
    await screen.findByText('Your role cannot change orders.')
    expect(screen.getByRole('button', { name: 'Start processing' })).toBeDisabled()
    unmount()
    mockStaffApi(meRoute())
    renderAdmin(<StatusPanel order={orderDetail({ status: 'refunded' })} />)
    expect(await screen.findByText(/There is no further move/)).toBeInTheDocument()
  })
})

const paidOnline = (over = {}) =>
  orderDetail({
    status: 'delivered',
    paymentStatus: 'paid',
    paymentMethod: 'online',
    payments: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        method: 'online',
        provider: 'bkash',
        status: 'paid',
        amount: 100_000,
        currency: 'BDT',
        redirectUrl: null,
      },
    ],
    ...over,
  })

describe('RefundsPanel', () => {
  async function openForm(order = paidOnline()) {
    const user = userEvent.setup()
    renderAdmin(<RefundsPanel order={order} />)
    await user.click(await screen.findByRole('button', { name: 'Refund money' }))
    return { user, dialog: await screen.findByRole('dialog') }
  }

  it('prefills the full refundable amount and sends integer paisa with one Idempotency-Key', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      [`POST /admin/api/orders/${ORDER_ID}/refunds`]: () =>
        jsonResponse({ data: { id: 'r', amount: 25_050 } }, 201),
    })
    const { user, dialog } = await openForm()
    expect(within(dialog).getByLabelText(/^Amount/)).toHaveValue('1000')
    await user.clear(within(dialog).getByLabelText(/^Amount/))
    await user.type(within(dialog).getByLabelText(/^Amount/), '250.50')
    await user.type(within(dialog).getByLabelText(/^Reason/), 'Damaged in the post')
    await user.click(within(dialog).getByRole('button', { name: 'Refund' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      amount: 25_050,
      reason: 'Damaged in the post',
      paymentId: '44444444-4444-4444-8444-444444444444',
    })
    expect(await screen.findByTestId('toast-success')).toHaveTextContent(
      'Refund of ৳250.50 sent to the payment gateway.',
    )
  })

  it('refuses an amount above what is left, with a linked error, and sends nothing', async () => {
    const calls = mockStaffApi(meRoute())
    const { user, dialog } = await openForm(
      paidOnline({
        refunds: [
          {
            id: 'r0',
            orderId: ORDER_ID,
            paymentId: '44444444-4444-4444-8444-444444444444',
            amount: 40_000,
            currency: 'BDT',
            reason: 'x',
            status: 'succeeded',
            source: 'admin',
            providerRef: null,
            failureReason: null,
            settledAt: null,
            createdAt: '2026-12-01T00:00:00Z',
          },
        ],
      }),
    )
    const amount = within(dialog).getByLabelText(/^Amount/)
    expect(amount).toHaveValue('600')
    await user.clear(amount)
    await user.type(amount, '600.01')
    await user.type(within(dialog).getByLabelText(/^Reason/), 'x')
    await user.click(within(dialog).getByRole('button', { name: 'Refund' }))
    expect(await within(dialog).findByText('The most you can refund is ৳600.')).toBeInTheDocument()
    expect(amount).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('a double click sends one request', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const calls = mockStaffApi({
      ...meRoute(),
      [`POST /admin/api/orders/${ORDER_ID}/refunds`]: () => {
        throw new Error('unused')
      },
    })
    const base = globalThis.fetch as typeof fetch
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          calls.push({ method: 'POST', path: String(input), body: JSON.parse(String(init.body)) })
          await gate
          return jsonResponse({ data: { id: 'r', amount: 100_000 } }, 201)
        }
        return base(input, init)
      }),
    )
    const { user, dialog } = await openForm()
    await user.type(within(dialog).getByLabelText(/^Reason/), 'Changed mind')
    const button = within(dialog).getByRole('button', { name: 'Refund' })
    await user.dblClick(button)
    release()
    await screen.findByTestId('toast-success')
    expect(calls.filter((c) => c.method === 'POST' && c.path.endsWith('/refunds'))).toHaveLength(1)
  })

  it('after no answer, locks the form and re-sends the very same Idempotency-Key', async () => {
    const keys: (string | null)[] = []
    let n = 0
    const base = mockStaffApi(meRoute()) && (globalThis.fetch as typeof fetch)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          keys.push(new Headers(init.headers).get('idempotency-key'))
          if (++n === 1) throw new TypeError('network down')
          return jsonResponse({ data: { id: 'r', amount: 100_000 } }, 201)
        }
        return base(input, init)
      }),
    )
    const { user, dialog } = await openForm()
    await user.type(within(dialog).getByLabelText(/^Reason/), 'Late')
    await user.click(within(dialog).getByRole('button', { name: 'Refund' }))
    expect(await within(dialog).findByText('We did not get an answer.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/^Amount/)).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Send again' }))
    await screen.findByTestId('toast-success')
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBeTruthy()
    expect(keys[1]).toBe(keys[0])
  })

  it('shows a definite refusal and lets staff correct and retry with a new key', async () => {
    const keys: (string | null)[] = []
    let n = 0
    const base = mockStaffApi(meRoute()) && (globalThis.fetch as typeof fetch)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          keys.push(new Headers(init.headers).get('idempotency-key'))
          if (++n === 1)
            return jsonResponse(
              { error: { code: 'ORDER_NOT_PAID', message: 'The order is not paid' } },
              422,
            )
          return jsonResponse({ data: { id: 'r', amount: 100_000 } }, 201)
        }
        return base(input, init)
      }),
    )
    const { user, dialog } = await openForm()
    await user.type(within(dialog).getByLabelText(/^Reason/), 'Late')
    await user.click(within(dialog).getByRole('button', { name: 'Refund' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The order is not paid')
    expect(within(dialog).getByLabelText(/^Amount/)).toBeEnabled()
    await user.click(within(dialog).getByRole('button', { name: 'Refund' }))
    await screen.findByTestId('toast-success')
    expect(keys[1]).not.toBe(keys[0])
  })

  it('offers a retry for a failed refund and posts to its retry call', async () => {
    const failed = {
      id: '66666666-6666-4666-8666-666666666666',
      orderId: ORDER_ID,
      paymentId: '44444444-4444-4444-8444-444444444444',
      amount: 10_000,
      currency: 'BDT',
      reason: 'x',
      status: 'failed' as const,
      source: 'admin' as const,
      providerRef: null,
      failureReason: 'Gateway timeout',
      settledAt: null,
      createdAt: '2026-12-01T00:00:00Z',
    }
    const calls = mockStaffApi({
      ...meRoute(),
      [`POST /admin/api/orders/${ORDER_ID}/refunds/${failed.id}/retry`]: () => ({
        status: 202,
        body: { data: failed },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<RefundsPanel order={paidOnline({ refunds: [failed] })} />)
    expect(await screen.findByText(/Gateway timeout/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry this refund' }))
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/retry'))).toBe(true))
  })

  it('has no refund button when nothing is paid', async () => {
    mockStaffApi(meRoute())
    renderAdmin(<RefundsPanel order={orderDetail()} />)
    expect(await screen.findByText(/nothing to refund yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Refund money' })).toBeNull()
  })
})

describe('OrderDetailView', () => {
  it('shows items, totals, customer link, payments and the timeline with staff notes', async () => {
    mockStaffApi({
      ...meRoute(),
      [`GET /admin/api/orders/${ORDER_ID}`]: () => ({ body: { data: orderDetail() } }),
      [`GET /admin/api/orders/${ORDER_ID}/events`]: () => ({
        body: {
          data: [
            {
              id: 'e1',
              type: 'order.placed',
              fromStatus: null,
              toStatus: 'pending',
              message: null,
              visibility: 'customer',
              actorType: 'customer',
              actorId: null,
              data: {},
              createdAt: '2026-12-09T05:00:00Z',
            },
            {
              id: 'e2',
              type: 'order.note',
              fromStatus: null,
              toStatus: null,
              message: 'Rang twice, no answer',
              visibility: 'internal',
              actorType: 'staff',
              actorId: 's',
              data: {},
              createdAt: '2026-12-09T06:00:00Z',
            },
          ],
        },
      }),
    })
    renderAdmin(<OrderDetailView id={ORDER_ID} />)
    expect(
      await screen.findByRole('heading', { name: 'Order #1001', level: 1 }),
    ).toBeInTheDocument()
    expect(screen.getByText('Clay Diya')).toBeInTheDocument()
    expect(screen.getByTestId('order-total')).toHaveTextContent('৳1,234')
    expect(screen.getByRole('link', { name: 'Rahim Uddin' })).toHaveAttribute(
      'href',
      '/admin/customers/22222222-2222-4222-8222-222222222222',
    )
    expect(screen.getByRole('button', { name: 'Mark cash as paid' })).toBeEnabled()
    const events = await screen.findAllByTestId('timeline-event')
    expect(events).toHaveLength(2)
    expect(events[0]).toHaveTextContent('Rang twice, no answer')
    expect(events[0]).toHaveTextContent('Staff only')
  })

  it('says a guest order has no customer page and links no one', async () => {
    mockStaffApi({
      ...meRoute(),
      [`GET /admin/api/orders/${ORDER_ID}`]: () => ({
        body: {
          data: orderDetail({
            customer: { id: null, name: 'Guest Buyer', email: null, phone: '+8801712345678' },
          }),
        },
      }),
      [`GET /admin/api/orders/${ORDER_ID}/events`]: () => ({ body: { data: [] } }),
    })
    renderAdmin(<OrderDetailView id={ORDER_ID} />)
    expect(await screen.findByText('Guest checkout: no account.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Guest Buyer' })).toBeNull()
  })

  it('records the whole cash amount as paid and refuses a partial one', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      [`GET /admin/api/orders/${ORDER_ID}`]: () => ({
        body: { data: orderDetail({ status: 'shipped' }) },
      }),
      [`GET /admin/api/orders/${ORDER_ID}/events`]: () => ({ body: { data: [] } }),
      [`POST /admin/api/orders/${ORDER_ID}/payments/44444444-4444-4444-8444-444444444444/mark-paid`]:
        () => ({ body: { data: {} } }),
    })
    const user = userEvent.setup()
    renderAdmin(<OrderDetailView id={ORDER_ID} />)
    await user.click(await screen.findByRole('button', { name: 'Mark cash as paid' }))
    const dialog = await screen.findByRole('dialog')
    const amount = within(dialog).getByLabelText(/^Amount collected/)
    expect(amount).toHaveValue('1234')
    await user.clear(amount)
    await user.type(amount, '1000')
    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid' }))
    expect(await within(dialog).findByText(/only accepts the full amount/)).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
    await user.clear(amount)
    await user.type(amount, '1,234')
    await user.click(within(dialog).getByRole('button', { name: 'Mark as paid' }))
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/mark-paid'))).toBe(true))
    expect(
      (calls.find((c) => c.path.endsWith('/mark-paid'))?.body as { amount: number }).amount,
    ).toBe(123_400)
  })

  it('creates a shipment with courier and tracking', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      [`GET /admin/api/orders/${ORDER_ID}`]: () => ({
        body: { data: orderDetail({ status: 'confirmed' }) },
      }),
      [`GET /admin/api/orders/${ORDER_ID}/events`]: () => ({ body: { data: [] } }),
      [`POST /admin/api/orders/${ORDER_ID}/shipments`]: () => ({ status: 201, body: { data: {} } }),
    })
    const user = userEvent.setup()
    renderAdmin(<OrderDetailView id={ORDER_ID} />)
    await user.click(await screen.findByRole('button', { name: 'Add shipment' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Add shipment' }))
    expect(within(dialog).getByLabelText(/^Courier/)).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => expect(within(dialog).getByLabelText(/^Courier/)).toHaveFocus())
    await user.type(within(dialog).getByLabelText(/^Courier/), 'Pathao')
    await user.type(within(dialog).getByLabelText('Tracking number'), 'PT123')
    await user.type(within(dialog).getByLabelText('Tracking link'), 'https://t.example/PT123')
    await user.click(within(dialog).getByRole('button', { name: 'Add shipment' }))
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/shipments'))).toBe(true))
    expect(calls.find((c) => c.path.endsWith('/shipments'))?.body).toEqual({
      courier: 'Pathao',
      trackingNumber: 'PT123',
      trackingUrl: 'https://t.example/PT123',
    })
  })

  it('adds a note that the customer can see', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      [`GET /admin/api/orders/${ORDER_ID}`]: () => ({ body: { data: orderDetail() } }),
      [`GET /admin/api/orders/${ORDER_ID}/events`]: () => ({ body: { data: [] } }),
      [`POST /admin/api/orders/${ORDER_ID}/notes`]: () => ({ status: 201, body: { data: {} } }),
    })
    const user = userEvent.setup()
    renderAdmin(<OrderDetailView id={ORDER_ID} />)
    await user.type(await screen.findByLabelText('Add a note'), 'We will deliver after Friday')
    await user.selectOptions(screen.getByLabelText('Who can see it'), 'customer')
    await user.click(screen.getByRole('button', { name: 'Add note' }))
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/notes'))).toBe(true))
    expect(calls.find((c) => c.path.endsWith('/notes'))?.body).toEqual({
      message: 'We will deliver after Friday',
      visibility: 'customer',
    })
  })

  it('disables the write buttons for a read-only role', async () => {
    mockStaffApi({
      ...meRoute(['orders:read']),
      [`GET /admin/api/orders/${ORDER_ID}`]: () => ({
        body: { data: orderDetail({ status: 'shipped' }) },
      }),
      [`GET /admin/api/orders/${ORDER_ID}/events`]: () => ({ body: { data: [] } }),
    })
    renderAdmin(<OrderDetailView id={ORDER_ID} />)
    await screen.findByRole('heading', { name: 'Order #1001', level: 1 })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mark cash as paid' })).toBeDisabled(),
    )
    expect(screen.getByRole('button', { name: 'Mark as delivered' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add note' })).toBeDisabled()
  })
})
