// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CouponCreate, CouponEditor } from './coupon-editor'
import { CouponList } from './coupon-list'
import { jsonResponse, mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { router } from '@/test/nav-mock'
import { couponRow, meRoute } from '@/test/order-fixtures'

vi.mock('next/navigation', async () => (await import('@/test/nav-mock')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

beforeEach(() => router.push.mockReset())
afterEach(() => vi.unstubAllGlobals())

const empty = { body: { data: [], pageInfo: { nextCursor: null, hasMore: false } } }

describe('CouponList', () => {
  it('lists coupons with their discount, then deletes one after confirming', async () => {
    const calls = mockStaffApi({
      ...meRoute(),
      'GET /admin/api/coupons': () => ({
        body: {
          data: [
            couponRow(),
            couponRow({
              id: '66666666-6666-4666-8666-666666666666',
              code: 'SHIP',
              type: 'free_shipping',
              value: 0,
              usageLimit: 50,
              usedCount: 4,
            }),
          ],
          pageInfo: { nextCursor: null, hasMore: false },
        },
      }),
      'DELETE /admin/api/coupons/55555555-5555-4555-8555-555555555555': () => ({ status: 204 }),
    })
    const user = userEvent.setup()
    renderAdmin(<CouponList />)
    const rows = await screen.findAllByTestId('coupon-row')
    expect(within(rows[0]!).getByText('10% off')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Free shipping')).toBeInTheDocument()
    expect(within(rows[1]!).getByText(/Used 4 of 50/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete EID10' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete coupon' }),
    )
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
  })

  it('shows a note instead of the list when the plan has no coupons', async () => {
    const calls = mockStaffApi(
      { ...meRoute(), 'GET /admin/api/coupons': () => empty },
      { 'coupons.enabled': false },
    )
    renderAdmin(<CouponList />)
    expect(await screen.findByText(/Coupons are not part of your plan/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /New coupon/ })).toBeNull()
    expect(calls.some((c) => c.path === '/admin/api/coupons')).toBe(false)
  })

  it('hides New coupon and Delete without coupons:write', async () => {
    mockStaffApi({
      ...meRoute(['coupons:read']),
      'GET /admin/api/coupons': () => ({
        body: { data: [couponRow()], pageInfo: { nextCursor: null, hasMore: false } },
      }),
    })
    renderAdmin(<CouponList />)
    await screen.findByTestId('coupon-row')
    await waitFor(() => expect(screen.queryByRole('link', { name: /New coupon/ })).toBeNull())
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull()
  })
})

describe('CouponCreate', () => {
  const rules = (extra = {}) => mockStaffApi({ ...meRoute(), ...extra })

  it('shows linked errors, focuses the first one and sends nothing', async () => {
    const calls = rules()
    const user = userEvent.setup()
    renderAdmin(<CouponCreate />)
    await user.click(await screen.findByRole('button', { name: 'Create coupon' }))
    const code = screen.getByLabelText(/^Code/)
    await waitFor(() => expect(code).toHaveFocus())
    expect(code).toHaveAttribute('aria-invalid', 'true')
    expect(
      document.getElementById(code.getAttribute('aria-describedby')!.split(' ').pop()!),
    ).toHaveTextContent(/3 to 40/)
    expect(screen.getByLabelText(/^Percentage off/)).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('creates a percentage coupon in basis points and paisa', async () => {
    const calls = rules({
      'POST /admin/api/coupons': () => ({
        status: 201,
        body: { data: couponRow({ code: 'EID10' }) },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<CouponCreate />)
    await user.type(await screen.findByLabelText(/^Code/), 'EID10')
    await user.type(screen.getByLabelText(/^Percentage off/), '12.5')
    await user.type(screen.getByLabelText(/^Minimum order/), '500')
    await user.type(screen.getByLabelText(/^Largest discount/), '200')
    await user.type(screen.getByLabelText('Total uses'), '100')
    await user.type(screen.getByLabelText('Uses per customer'), '1')
    await user.click(screen.getByRole('button', { name: 'Create coupon' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/coupons'))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      code: 'EID10',
      type: 'percentage',
      value: 1250,
      minSubtotal: 50_000,
      maxDiscount: 20_000,
      startsAt: null,
      endsAt: null,
      usageLimit: 100,
      perCustomerLimit: 1,
      appliesTo: 'all',
      productIds: [],
      categoryIds: [],
      status: 'active',
    })
  })

  it('switches the value field with the type and refuses a bad date range', async () => {
    const calls = rules()
    const user = userEvent.setup()
    renderAdmin(<CouponCreate />)
    await user.selectOptions(await screen.findByLabelText(/^Discount type/), 'fixed')
    expect(screen.queryByLabelText(/^Percentage off/)).toBeNull()
    await user.type(screen.getByLabelText(/^Code/), 'TAKA100')
    await user.type(screen.getByLabelText(/^Amount off/), '100')
    await user.type(screen.getByLabelText('Starts'), '2026-12-10T10:00')
    await user.type(screen.getByLabelText('Ends'), '2026-12-09T10:00')
    await user.click(screen.getByRole('button', { name: 'Create coupon' }))
    expect(await screen.findByText('The end must be after the start.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('shows a taken code on the code field', async () => {
    rules({
      'POST /admin/api/coupons': () =>
        jsonResponse({ error: { code: 'COUPON_CODE_TAKEN', message: 'taken' } }, 409),
    })
    const user = userEvent.setup()
    renderAdmin(<CouponCreate />)
    await user.type(await screen.findByLabelText(/^Code/), 'EID10')
    await user.type(screen.getByLabelText(/^Percentage off/), '10')
    await user.click(screen.getByRole('button', { name: 'Create coupon' }))
    expect(await screen.findByText('Another coupon already uses this code.')).toBeInTheDocument()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('needs a category when it applies to categories', async () => {
    rules({
      'GET /admin/api/categories': () => ({
        body: { data: [{ id: 'c1', name: 'Kitchen', parentId: null, children: [] }] },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<CouponCreate />)
    await user.type(await screen.findByLabelText(/^Code/), 'KITCHEN')
    await user.type(screen.getByLabelText(/^Percentage off/), '5')
    await user.selectOptions(screen.getByLabelText('Applies to'), 'categories')
    await user.click(screen.getByRole('button', { name: 'Create coupon' }))
    expect(await screen.findByText('Choose at least one category.')).toBeInTheDocument()
    await user.click(await screen.findByRole('checkbox', { name: 'Kitchen' }))
    expect(screen.queryByText('Choose at least one category.')).toBeNull()
  })
})

describe('CouponEditor', () => {
  it('loads the coupon, edits it and patches the whole coupon', async () => {
    const id = '55555555-5555-4555-8555-555555555555'
    const calls = mockStaffApi({
      ...meRoute(),
      [`GET /admin/api/coupons/${id}`]: () => ({
        body: { data: couponRow({ usageLimit: 10, endsAt: '2026-12-31T17:59:00.000Z' }) },
      }),
      [`PATCH /admin/api/coupons/${id}`]: () => ({ body: { data: couponRow() } }),
    })
    const user = userEvent.setup()
    renderAdmin(<CouponEditor id={id} />)
    const percent = await screen.findByLabelText(/^Percentage off/)
    await waitFor(() => expect(percent).toHaveValue('10'))
    expect(screen.getByLabelText('Ends')).toHaveValue('2026-12-31T23:59')
    await user.selectOptions(screen.getByLabelText('Status'), 'disabled')
    await user.click(screen.getByRole('button', { name: 'Save coupon' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({
      code: 'EID10',
      value: 1000,
      usageLimit: 10,
      endsAt: '2026-12-31T23:59:00+06:00',
      status: 'disabled',
    })
  })
})
