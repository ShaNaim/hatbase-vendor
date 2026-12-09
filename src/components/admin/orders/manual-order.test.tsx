// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ManualOrder } from './manual-order'
import { jsonResponse, mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { router } from '@/test/nav-mock'
import { meRoute, orderDetail } from '@/test/order-fixtures'

vi.mock('next/navigation', async () => (await import('@/test/nav-mock')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

beforeEach(() => {
  sessionStorage.clear()
  router.push.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

const PID = '77777777-7777-4777-8777-777777777777'
const VID = '88888888-8888-4888-8888-888888888888'

const catalogue = {
  'GET /admin/api/products': () => ({
    body: {
      data: [{ id: PID, title: 'Clay Diya', slug: 'clay-diya', status: 'active' }],
      pageInfo: { nextCursor: null, hasMore: false },
    },
  }),
  [`GET /admin/api/products/${PID}`]: () => ({
    body: {
      data: {
        id: PID,
        title: 'Clay Diya',
        variants: [
          {
            id: VID,
            title: 'Large',
            sku: 'D-L',
            price: 55_000,
            stock: 3,
            trackInventory: true,
            allowBackorder: false,
            isDefault: false,
          },
        ],
      },
    },
  }),
  'GET /admin/api/shipping-zones': () => ({
    body: {
      data: [
        {
          id: 'z',
          name: 'Inside Dhaka',
          rates: [
            { id: 'rate-1', name: 'Standard', amount: 6_000, codAllowed: true },
            { id: 'rate-2', name: 'Prepaid only', amount: 5_000, codAllowed: false },
          ],
        },
      ],
    },
  }),
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Find a product'), 'diya')
  await user.click(await screen.findByRole('button', { name: 'Choose variant' }))
  await user.click(await screen.findByRole('button', { name: 'Add Clay Diya Large' }))
  await user.type(screen.getByLabelText(/^Phone number/), '017 1234 5678')
  await user.type(screen.getByLabelText(/^Full name/), 'Rahim Uddin')
  await user.type(screen.getByLabelText(/^Address\s*\*?$/), 'House 12, Road 3')
  await user.selectOptions(screen.getByLabelText(/^District/), 'Dhaka')
  await user.selectOptions(screen.getByLabelText(/^Shipping\s*\*?$/), 'rate-1')
}

describe('ManualOrder', () => {
  it('names every missing piece, focuses the first, and sends nothing', async () => {
    const calls = mockStaffApi({ ...meRoute(), ...catalogue })
    const user = userEvent.setup()
    renderAdmin(<ManualOrder />)
    await user.click(await screen.findByRole('button', { name: 'Place order' }))
    const phone = screen.getByLabelText(/^Phone number/)
    await waitFor(() => expect(phone).toHaveFocus())
    expect(phone).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/^District/)).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('needs at least one product', async () => {
    const calls = mockStaffApi({ ...meRoute(), ...catalogue })
    const user = userEvent.setup()
    renderAdmin(<ManualOrder />)
    await user.type(await screen.findByLabelText(/^Phone number/), '01712345678')
    await user.type(screen.getByLabelText(/^Full name/), 'Rahim Uddin')
    await user.type(screen.getByLabelText(/^Address\s*\*?$/), 'House 12')
    await user.selectOptions(screen.getByLabelText(/^District/), 'Dhaka')
    await user.selectOptions(screen.getByLabelText(/^Shipping\s*\*?$/), 'manual')
    await user.type(screen.getByLabelText(/^Shipping charge/), '60')
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    expect(await screen.findByText('Add at least one product.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('lists only cash-on-delivery rates and places a cash order with an Idempotency-Key', async () => {
    const posted: { key: string | null; body: unknown }[] = []
    const base = mockStaffApi({ ...meRoute(), ...catalogue }) && (globalThis.fetch as typeof fetch)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          posted.push({
            key: new Headers(init.headers).get('idempotency-key'),
            body: JSON.parse(String(init.body)),
          })
          return jsonResponse(
            { data: orderDetail({ id: 'new-id', number: 1234, source: 'admin' }) },
            201,
          )
        }
        return base(input, init)
      }),
    )
    const user = userEvent.setup()
    renderAdmin(<ManualOrder />)
    await fill(user)
    const options = within(screen.getByLabelText(/^Shipping\s*\*?$/))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options.some((t) => t?.includes('Prepaid only'))).toBe(false)
    expect(options.some((t) => t?.includes('Inside Dhaka: Standard (৳60)'))).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/orders/new-id'))
    expect(posted).toHaveLength(1)
    expect(posted[0]?.key).toBeTruthy()
    expect(posted[0]?.body).toMatchObject({
      items: [{ variantId: VID, quantity: 1 }],
      contact: { phone: '+8801712345678' },
      shippingAddress: { name: 'Rahim Uddin', district: 'Dhaka', country: 'BD' },
      shippingRateId: 'rate-1',
      paymentMethod: 'cod',
    })
  })

  it('a double click places one order', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    let posts = 0
    const base = mockStaffApi({ ...meRoute(), ...catalogue }) && (globalThis.fetch as typeof fetch)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          posts++
          await gate
          return jsonResponse({ data: orderDetail({ id: 'new-id', number: 1234 }) }, 201)
        }
        return base(input, init)
      }),
    )
    const user = userEvent.setup()
    renderAdmin(<ManualOrder />)
    await fill(user)
    await user.dblClick(screen.getByRole('button', { name: 'Place order' }))
    release()
    await waitFor(() => expect(router.push).toHaveBeenCalled())
    expect(posts).toBe(1)
  })

  it('after no answer, locks the form and sends the same key again', async () => {
    const keys: (string | null)[] = []
    let n = 0
    const base = mockStaffApi({ ...meRoute(), ...catalogue }) && (globalThis.fetch as typeof fetch)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          keys.push(new Headers(init.headers).get('idempotency-key'))
          if (++n === 1) throw new TypeError('offline')
          return jsonResponse({ data: orderDetail({ id: 'new-id', number: 1234 }) }, 201)
        }
        return base(input, init)
      }),
    )
    const user = userEvent.setup()
    renderAdmin(<ManualOrder />)
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    expect(await screen.findByText('We did not get an answer.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Full name/)).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Send again' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/orders/new-id'))
    expect(keys[1]).toBe(keys[0])
  })

  it('shows the platform refusal and allows a corrected order with a new key', async () => {
    const keys: (string | null)[] = []
    let n = 0
    const base = mockStaffApi({ ...meRoute(), ...catalogue }) && (globalThis.fetch as typeof fetch)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          keys.push(new Headers(init.headers).get('idempotency-key'))
          if (++n === 1)
            return jsonResponse({ error: { code: 'INSUFFICIENT_STOCK', message: 'No stock' } }, 409)
          return jsonResponse({ data: orderDetail({ id: 'new-id', number: 1234 }) }, 201)
        }
        return base(input, init)
      }),
    )
    const user = userEvent.setup()
    renderAdmin(<ManualOrder />)
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    expect(await screen.findByText(/not enough stock/)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Full name/)).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    await waitFor(() => expect(router.push).toHaveBeenCalled())
    expect(keys[1]).not.toBe(keys[0])
  })

  it('warns when the quantity is above the stock and sends the typed quantity', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      ...catalogue,
      'POST /admin/api/orders': () => ({
        status: 201,
        body: { data: orderDetail({ id: 'new-id' }) },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<ManualOrder />)
    await fill(user)
    const qty = screen.getByLabelText('Quantity')
    await user.clear(qty)
    await user.type(qty, '5')
    expect(screen.getByText('Only 3 in stock.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect((calls.find((c) => c.method === 'POST')?.body as { items: unknown }).items).toEqual([
      { variantId: VID, quantity: 5 },
    ])
  })

  it('without shipping:read the charge is typed by hand', async () => {
    const calls = mockStaffApi({
      ...meRoute(['orders:read', 'orders:write', 'products:read']),
      ...catalogue,
    })
    renderAdmin(<ManualOrder />)
    expect(await screen.findByText(/cannot read shipping rates/)).toBeInTheDocument()
    expect(calls.some((c) => c.path.endsWith('/shipping-zones'))).toBe(false)
  })
})
