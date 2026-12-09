// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CategoryView } from '../catalog/category-view'
import { ProductForm } from './product-form'
import { StockDialog } from './stock-dialog'
import { VariantsPanel } from './variants-panel'
import { mockStaffApi, renderAdmin, router } from '@/test/admin-utils'
import type { ProductDetail } from '@/features/admin/types'

vi.mock('next/navigation', async () => (await import('@/test/admin-utils')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

const TITLE = /^Title\s*\*?$/

beforeEach(() => {
  router.push.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

describe('ProductForm (new)', () => {
  it('shows linked errors, focuses the first one, and sends nothing', async () => {
    const calls = mockStaffApi()
    const user = userEvent.setup()
    renderAdmin(<ProductForm />)
    await user.click(await screen.findByRole('button', { name: 'Create product' }))
    const title = screen.getByLabelText(TITLE)
    await waitFor(() => expect(title).toHaveFocus())
    expect(title).toHaveAttribute('aria-invalid', 'true')
    const described = title.getAttribute('aria-describedby')
    expect(described).toBeTruthy()
    expect(document.getElementById(described as string)).toHaveTextContent('Enter a title.')
    expect(screen.getByLabelText(/^Price/)).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('makes a slug from the title, sends paisa as integers and opens the new product', async () => {
    const calls = mockStaffApi({
      'POST /admin/api/products': () => ({
        status: 201,
        body: { data: { id: 'p-1', title: 'Clay Diya' } },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<ProductForm />)
    await user.type(await screen.findByLabelText(TITLE), 'Clay Diya (Set of 6)')
    expect(screen.getByLabelText(/Web address/)).toHaveValue('clay-diya-set-of-6')
    await user.type(screen.getByLabelText(/^Price/), '1,250.50')
    await user.selectOptions(screen.getByLabelText('Status'), 'active')
    await user.click(screen.getByRole('button', { name: 'Create product' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/products/p-1'))
    const post = calls.find((c) => c.method === 'POST')!
    expect(post.body).toMatchObject({
      title: 'Clay Diya (Set of 6)',
      slug: 'clay-diya-set-of-6',
      status: 'active',
      price: 125050,
      stock: 0,
    })
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Created Clay Diya')
  })

  it('refuses a price with three decimals', async () => {
    mockStaffApi()
    const user = userEvent.setup()
    renderAdmin(<ProductForm />)
    await user.type(await screen.findByLabelText(TITLE), 'Mug')
    await user.type(screen.getByLabelText(/^Price/), '10.999')
    await user.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByText(/Enter a price in taka/)).toBeInTheDocument()
  })

  it('shows the API plan-limit answer as a plain message', async () => {
    mockStaffApi({
      'POST /admin/api/products': () => ({
        status: 402,
        body: {
          error: { code: 'PLAN_LIMIT_REACHED', message: 'limit', details: { key: 'products.max' } },
        },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<ProductForm />)
    await user.type(await screen.findByLabelText(TITLE), 'Mug')
    await user.type(screen.getByLabelText(/^Price/), '10')
    await user.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(
      /limit for products is reached/,
    )
  })

  it('hides Bengali fields when the plan has no languages', async () => {
    mockStaffApi({}, { 'multi_language.enabled': false })
    renderAdmin(<ProductForm />)
    await screen.findByRole('button', { name: 'Create product' })
    await waitFor(() => expect(screen.queryByLabelText('Title in Bengali')).not.toBeInTheDocument())
  })
})

describe('StockDialog', () => {
  const variant = { id: 'v-1', label: 'Small', stock: 10 }

  it('previews the result and sends a delta with reason and note', async () => {
    const calls = mockStaffApi({
      'POST /admin/api/inventory/adjust': () => ({
        body: {
          data: {
            variantId: 'v-1',
            productId: 'p',
            previousStock: 10,
            stock: 7,
            delta: -3,
            movementId: 'm',
          },
        },
      }),
    })
    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderAdmin(<StockDialog open onOpenChange={onOpenChange} variant={variant} />)
    await user.type(screen.getByLabelText('Change'), '-3')
    expect(screen.getByText('Stock will be 7.')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Note/), 'Two broke')
    await user.click(screen.getByRole('button', { name: 'Save stock' }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      variantId: 'v-1',
      reason: 'adjustment',
      note: 'Two broke',
      delta: -3,
    })
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Stock of Small is now 7.')
  })

  it('can set an exact number', async () => {
    const calls = mockStaffApi({
      'POST /admin/api/inventory/adjust': () => ({ body: { data: { stock: 4 } } }),
    })
    const user = userEvent.setup()
    renderAdmin(<StockDialog open onOpenChange={() => {}} variant={variant} />)
    await user.click(screen.getByLabelText('Set the exact number'))
    await user.type(screen.getByLabelText('New stock'), '4')
    await user.click(screen.getByRole('button', { name: 'Save stock' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ set: 4 })
  })

  it('warns before sending a change below zero, and shows the API refusal politely', async () => {
    mockStaffApi({
      'POST /admin/api/inventory/adjust': () => ({
        status: 409,
        body: { error: { code: 'INSUFFICIENT_STOCK', message: 'no' } },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<StockDialog open onOpenChange={() => {}} variant={variant} />)
    await user.type(screen.getByLabelText('Change'), '-30')
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('below zero')
    await user.click(screen.getByRole('button', { name: 'Save stock' }))
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(/below zero/)
  })

  it('asks for a valid number', async () => {
    const calls = mockStaffApi()
    const user = userEvent.setup()
    renderAdmin(<StockDialog open onOpenChange={() => {}} variant={variant} />)
    await user.type(screen.getByLabelText('Change'), '1.5')
    await user.click(screen.getByRole('button', { name: 'Save stock' }))
    expect(await screen.findByText(/whole number/)).toBeInTheDocument()
    expect(screen.getByLabelText('Change')).toHaveFocus()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })
})

describe('CategoryView', () => {
  it('creates a top-level category and shows the tree', async () => {
    const calls = mockStaffApi({
      'GET /admin/api/categories': () => ({
        body: {
          data: [
            {
              id: 'c1',
              parentId: null,
              name: 'Kitchen',
              slug: 'kitchen',
              children: [],
              translations: {},
              sort: 0,
            },
          ],
        },
      }),
      'POST /admin/api/categories': () => ({ status: 201, body: { data: { id: 'c2' } } }),
    })
    const user = userEvent.setup()
    renderAdmin(<CategoryView />)
    expect(await screen.findByText('Kitchen')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /New category/ }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))
    expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/^Name\s*\*?$/), 'Bedroom')
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      name: 'Bedroom',
      slug: 'bedroom',
      parentId: null,
      description: null,
    })
  })

  it('does not offer a category as its own parent', async () => {
    mockStaffApi({
      'GET /admin/api/categories': () => ({
        body: {
          data: [
            {
              id: 'a',
              parentId: null,
              name: 'A',
              slug: 'a',
              translations: {},
              sort: 0,
              children: [
                {
                  id: 'b',
                  parentId: 'a',
                  name: 'B',
                  slug: 'b',
                  translations: {},
                  sort: 0,
                  children: [],
                },
              ],
            },
            {
              id: 'e',
              parentId: null,
              name: 'E',
              slug: 'e',
              translations: {},
              sort: 0,
              children: [],
            },
          ],
        },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<CategoryView />)
    await user.click(await screen.findByRole('button', { name: 'Edit A' }))
    const dialog = await screen.findByRole('dialog')
    const options = within(within(dialog).getByLabelText('Parent category'))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toEqual(['None (top level)', 'E'])
  })
})

describe('VariantsPanel options', () => {
  const product = {
    id: 'p1',
    title: 'Diya',
    price: 10000,
    stock: 3,
    updatedAt: 't',
    options: [],
    variants: [
      {
        id: 'v0',
        isDefault: true,
        title: 'Default',
        optionValues: [],
        position: 0,
        stock: 3,
        price: 10000,
        lowStockThreshold: 5,
        trackInventory: true,
        allowBackorder: false,
      },
    ],
  } as unknown as ProductDetail

  it('checks the options in words, then sends them with trimmed, unique values', async () => {
    const calls = mockStaffApi({
      'PUT /admin/api/products/p1/options': () => ({ body: { data: { ...product, options: [] } } }),
    })
    const user = userEvent.setup()
    renderAdmin(<VariantsPanel product={product} />)
    await user.type(await screen.findByLabelText('Values'), 'S, M')
    await user.click(screen.getByRole('button', { name: 'Save options' }))
    expect(await screen.findByText(/Give every option a name/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Option 1 name'), 'Size')
    await user.clear(screen.getByLabelText('Values'))
    await user.type(screen.getByLabelText('Values'), ' S, M , s')
    await user.click(screen.getByRole('button', { name: 'Save options' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({
      options: [{ name: 'Size', values: ['S', 'M'] }],
    })
  })
})
