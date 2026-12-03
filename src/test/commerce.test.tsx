// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient } from '@tanstack/react-query'
import type * as NextIntl from 'next-intl'
import en from '../../messages/en.json'
import bn from '../../messages/bn.json'
import { AddToCart } from '@/components/commerce/add-to-cart'
import { CartView } from '@/components/commerce/cart-view'
import { CartLink } from '@/components/commerce/cart-link'
import { CheckoutForm } from '@/components/checkout/checkout-form'
import { CodeEntry, initialWait, waitFrom } from '@/components/orders/code-entry'
import { RecoverView } from '@/components/orders/recover-view'
import { TrackForm } from '@/components/orders/track-form'
import { CartController, type CartApi } from '@/features/cart/controller'
import { CartProvider } from '@/features/cart/provider'
import { createTokenStore } from '@/features/cart/token-store'
import type { Cart, CartLine, Order } from '@/features/cart/types'
import { HaatbaseError } from '@/lib/haatbase/errors'

type Intl = typeof NextIntl
const state = vi.hoisted(() => ({ locale: 'en' as 'en' | 'bn', push: vi.fn(), replace: vi.fn() }))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: Record<string, unknown>) => (
    <a href={`/en${href as string}`} {...rest}>
      {children as string}
    </a>
  ),
  useRouter: () => ({ push: state.push, replace: state.replace }),
  usePathname: () => '/',
}))
vi.mock('next-intl', async () => {
  const actual = await vi.importActual<Intl>('next-intl')
  return {
    ...actual,
    useLocale: () => state.locale,
    useTranslations: (namespace: string) =>
      actual.createTranslator({
        locale: state.locale,
        messages: state.locale === 'en' ? en : bn,
        namespace,
      } as never),
  }
})

const err = (status: number, code: string, details?: unknown, retryAfter?: number) =>
  new HaatbaseError({ status, code, message: code, details, retryAfter })

const line = (over: Partial<CartLine> = {}): CartLine => ({
  id: 'l1',
  variantId: 'v1',
  productId: 'p1',
  title: 'Clay mug',
  translations: { bn: { title: 'মাটির মগ' } },
  variantTitle: 'Blue',
  sku: 'M',
  image: null,
  quantity: 2,
  unitPrice: 45000,
  lineSubtotal: 90000,
  discountTotal: 0,
  taxTotal: 0,
  total: 90000,
  available: true,
  warnings: [],
  ...over,
})
const cartOf = (over: Partial<Cart> = {}): Cart =>
  ({
    id: 'c1',
    status: 'active',
    currency: 'BDT',
    email: null,
    phone: null,
    items: [line()],
    itemCount: 2,
    coupon: null,
    totals: {
      subtotal: 90000,
      discountTotal: 0,
      taxTotal: 0,
      shippingTotal: null,
      freeShipping: false,
      grandTotal: 90000,
      taxInclusive: false,
      taxRateBps: 0,
    },
    ok: true,
    lastActivityAt: '2026-12-03T00:00:00Z',
    ...over,
  }) as Cart

function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

function harness(initialCart: Cart | null, over: Record<string, unknown> = {}) {
  const tokens = createTokenStore('pk_test_x', memoryStorage(), null)
  if (initialCart) tokens.set('tok')
  const api = {
    createCart: vi.fn(async () => ({ cart: cartOf({ items: [], itemCount: 0 }), token: 'tok' })),
    getCart: vi.fn(async () => initialCart ?? cartOf()),
    addItem: vi.fn(async () => cartOf()),
    updateItem: vi.fn(async () => cartOf()),
    removeItem: vi.fn(async () => cartOf({ items: [], itemCount: 0 })),
    applyCoupon: vi.fn(async () => cartOf()),
    removeCoupon: vi.fn(async () => cartOf()),
    shippingRates: vi.fn(),
    checkout: vi.fn(),
    recover: vi.fn(),
    trackOrder: vi.fn(),
    ...over,
  }
  const controller = new CartController({ api: api as unknown as CartApi, tokens })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const override = {
    publishableKey: 'pk_test_x',
    api: api as never,
    controller,
    tokens,
    queryClient,
  }
  const wrap = (ui: React.ReactNode) => <CartProvider override={override}>{ui}</CartProvider>
  return { api, tokens, wrap }
}

afterEach(() => {
  cleanup()
  state.locale = 'en'
  state.push.mockReset()
  state.replace.mockReset()
  sessionStorage.clear()
})

describe('AddToCart', () => {
  it('adds, announces it and links to the cart', async () => {
    const h = harness(null)
    render(h.wrap(<AddToCart variantId="v1" inStock productTitle="Clay mug" />))
    await userEvent.click(screen.getByRole('button', { name: 'One more' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Added 2 × Clay mug'))
    expect(h.api.createCart).toHaveBeenCalledTimes(1)
    expect(h.api.addItem).toHaveBeenCalledWith('tok', 'v1', 2)
    expect(
      within(screen.getByRole('status')).getByRole('link', { name: 'View cart' }),
    ).toBeVisible()
  })
  it('keeps the quantity between 1 and 99', async () => {
    const h = harness(null)
    render(h.wrap(<AddToCart variantId="v1" inStock productTitle="x" />))
    const q = screen.getByRole('textbox', { name: 'Quantity' })
    await userEvent.clear(q)
    await userEvent.type(q, '250') // two digits at most
    expect(q).toHaveValue('25')
    await userEvent.clear(q)
    await userEvent.type(q, '99')
    expect(screen.getByRole('button', { name: 'One more' })).toBeDisabled()
    await userEvent.clear(q)
    fireEvent.blur(q)
    expect(q).toHaveValue('1')
    expect(screen.getByRole('button', { name: 'One less' })).toBeDisabled()
    await userEvent.clear(q)
    await userEvent.type(q, '৩')
    expect(q).toHaveValue('3')
  })
  it('cannot add a sold out variant', async () => {
    const h = harness(null)
    render(h.wrap(<AddToCart variantId="v1" inStock={false} productTitle="x" />))
    const button = screen.getByRole('button', { name: 'Sold out' })
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(h.api.createCart).not.toHaveBeenCalled()
  })
  it.each([
    [err(409, 'INSUFFICIENT_STOCK', { available: 2 }), 'Only 2 are left in stock.'],
    [err(404, 'VARIANT_NOT_FOUND'), 'This item is no longer available.'],
    [err(422, 'CART_LINE_LIMIT'), 'Your cart is full'],
    [err(422, 'QUANTITY_LIMIT', { max: 99 }), 'at most 99'],
    [err(429, 'RATE_LIMITED', undefined, 30), 'wait 30 seconds'],
    [err(0, 'NETWORK_ERROR'), 'could not reach the shop'],
  ])('shows the error %#', async (error, text) => {
    const h = harness(null, { addItem: vi.fn().mockRejectedValue(error) })
    render(h.wrap(<AddToCart variantId="v1" inStock productTitle="x" />))
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
  })
  it('makes no request while the page is just shown', () => {
    const h = harness(null)
    render(
      h.wrap(
        <>
          <CartLink />
          <AddToCart variantId="v1" inStock productTitle="x" />
        </>,
      ),
    )
    expect(h.api.getCart).not.toHaveBeenCalled()
    expect(h.api.createCart).not.toHaveBeenCalled()
  })
})

describe('CartLink', () => {
  it('shows the count, in Bengali digits on /bn', async () => {
    const h = harness(cartOf({ itemCount: 3 }))
    state.locale = 'bn'
    render(h.wrap(<CartLink />))
    expect(await screen.findByText('৩')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveTextContent('কার্ট, ৩টি পণ্য')
  })
})

describe('CartView', () => {
  it('is empty and calls nothing for a visitor without a cart', () => {
    const h = harness(null)
    render(h.wrap(<CartView />))
    expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument()
    expect(h.api.getCart).not.toHaveBeenCalled()
  })
  it('shows lines with the Bengali title and the API totals, and a checkout link only when ok', async () => {
    state.locale = 'bn'
    const h = harness(cartOf())
    render(h.wrap(<CartView />))
    expect((await screen.findAllByText('মাটির মগ')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('৳৯০০').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'চেকআউট' })).toHaveAttribute('href', '/en/checkout')
  })
  it('shows tax as included or added, and a coupon discount', async () => {
    const h = harness(
      cartOf({
        coupon: { code: 'WELCOME10', type: 'percentage', valid: true, problem: null },
        totals: {
          subtotal: 90000,
          discountTotal: 9000,
          taxTotal: 5000,
          shippingTotal: null,
          freeShipping: false,
          grandTotal: 81000,
          taxInclusive: true,
          taxRateBps: 750,
        },
      }),
    )
    render(h.wrap(<CartView />))
    expect(await screen.findByText('Includes tax')).toBeInTheDocument()
    expect(screen.getByText('Discount (WELCOME10)')).toBeInTheDocument()
    expect(screen.getByText('৳810')).toBeInTheDocument()
  })
  it('blocks checkout and explains each warning; accepting the price updates the line', async () => {
    const warned = cartOf({
      ok: false,
      items: [
        line({
          id: 'a',
          warnings: [{ code: 'PRICE_CHANGED', message: 'm', from: 40000, to: 45000 }],
        }),
        line({ id: 'b', warnings: [{ code: 'OUT_OF_STOCK', message: 'm', available: 1 }] }),
        line({
          id: 'c',
          available: false,
          warnings: [{ code: 'PRODUCT_UNAVAILABLE', message: 'm' }],
        }),
      ],
    })
    const h = harness(warned)
    render(h.wrap(<CartView />))
    expect(await screen.findByText('The price changed from ৳400 to ৳450.')).toBeInTheDocument()
    expect(screen.getByText(/Only 1 left/)).toBeInTheDocument()
    expect(screen.getByText(/no longer available/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Check out' })).toBeNull()
    expect(screen.getByText(/Fix the items marked above/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Accept new price' }))
    await waitFor(() => expect(h.api.updateItem).toHaveBeenCalledWith('tok', 'a', 2))
  })
  it('rapid quantity clicks send the last value and the stepper shows it at once', async () => {
    let quantity = 2
    const updateItem = vi.fn(async (_t: string, _l: string, q: number) => {
      quantity = q
      return cartOf({ items: [line({ quantity })] })
    })
    const h = harness(cartOf(), { updateItem })
    render(h.wrap(<CartView />))
    const more = await screen.findByRole('button', { name: 'One more' })
    fireEvent.click(more)
    fireEvent.click(more)
    fireEvent.click(more)
    expect(screen.getByRole('group', { name: /Quantity of/ })).toHaveTextContent('5') // shown at once
    await waitFor(() => expect(h.api.updateItem).toHaveBeenLastCalledWith('tok', 'l1', 5))
  })
  it('removes a line', async () => {
    const h = harness(cartOf())
    render(h.wrap(<CartView />))
    await userEvent.click(await screen.findByRole('button', { name: /Remove/ }))
    await waitFor(() => expect(h.api.removeItem).toHaveBeenCalledWith('tok', 'l1'))
    expect(await screen.findByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument()
  })
  it('applies a coupon and maps its errors', async () => {
    const h = harness(cartOf(), {
      applyCoupon: vi
        .fn()
        .mockRejectedValueOnce(err(404, 'COUPON_NOT_FOUND'))
        .mockRejectedValueOnce(err(422, 'COUPON_MIN_SUBTOTAL', { minSubtotal: 200000 }))
        .mockResolvedValueOnce(
          cartOf({ coupon: { code: 'WELCOME10', type: 'percentage', valid: true, problem: null } }),
        ),
    })
    render(h.wrap(<CartView />))
    const input = await screen.findByLabelText('Have a coupon code?')
    await userEvent.type(input, 'nope{enter}')
    expect(await screen.findByText('We do not know that coupon code.')).toBeInTheDocument()
    expect(input).toHaveFocus()
    await userEvent.clear(input)
    await userEvent.type(input, 'big{enter}')
    expect(await screen.findByText('Spend at least ৳2,000 to use this coupon.')).toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, 'welcome10{enter}')
    expect(await screen.findByText('applied')).toBeInTheDocument()
  })
  it('explains a coupon that stopped being valid', async () => {
    const h = harness(
      cartOf({
        coupon: {
          code: 'OLD',
          type: 'fixed',
          valid: false,
          problem: { code: 'COUPON_EXPIRED', message: 'expired' },
        },
      }),
    )
    render(h.wrap(<CartView />))
    expect(await screen.findByText(/stopped being valid/)).toHaveTextContent(
      'This coupon has expired.',
    )
    await userEvent.click(screen.getByRole('button', { name: /Remove\s*OLD/ }))
    await waitFor(() => expect(h.api.removeCoupon).toHaveBeenCalled())
  })
  it('says so when the cart cannot be loaded, and retries', async () => {
    const getCart = vi
      .fn()
      .mockRejectedValueOnce(err(0, 'NETWORK_ERROR'))
      .mockResolvedValue(cartOf())
    const h = harness(cartOf(), { getCart })
    render(h.wrap(<CartView />))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not reach the shop')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect((await screen.findAllByText('Clay mug')).length).toBeGreaterThan(0)
  })
})

describe('CheckoutForm', () => {
  const methods = [
    { code: 'cod', name: 'Cash on delivery' },
    { code: 'online', name: 'Online' },
  ]
  const rates = (over: Record<string, unknown> = {}) => ({
    district: 'Dhaka',
    division: 'Dhaka',
    zone: { id: 'z', name: 'Inside Dhaka' },
    weightG: 500,
    amountAfterDiscount: 90000,
    freeShipping: false,
    rates: [
      {
        id: 'r1',
        zoneId: 'z',
        zoneName: 'Inside Dhaka',
        name: 'Standard',
        type: 'flat',
        amount: 6000,
        baseAmount: 6000,
        free: false,
        freeReason: null,
        freeOverSubtotal: null,
        estimatedDaysMin: 1,
        estimatedDaysMax: 3,
        codAllowed: true,
        ...over,
      },
    ],
  })

  async function fill(user: ReturnType<typeof userEvent.setup>, phone = '০১৭১২৩৪৫৬৭৮') {
    await user.type(screen.getByLabelText('Phone number'), phone)
    await user.type(screen.getByLabelText('Full name'), 'Rahim Uddin')
    await user.type(screen.getByLabelText('Address'), 'House 1, Road 2')
    await user.selectOptions(screen.getByLabelText('District'), 'Dhaka')
  }

  it('converts Bengali digits, offers the district delivery options and hides COD when not allowed', async () => {
    const user = userEvent.setup()
    const shippingRates = vi.fn().mockResolvedValue(rates({ codAllowed: false }))
    const h = harness(cartOf(), { shippingRates })
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await screen.findByLabelText('Phone number')
    await fill(user)
    expect(screen.getByText('We will use +8801712345678')).toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: /Standard/ })).toBeInTheDocument()
    expect(shippingRates).toHaveBeenCalledWith('tok', 'Dhaka')
    // The only rate was chosen for us and it forbids COD: only online is offered.
    await waitFor(() =>
      expect(screen.queryByRole('radio', { name: /Cash on delivery/ })).toBeNull(),
    )
    expect(screen.getByRole('radio', { name: /Pay online/ })).toBeChecked()
    expect(screen.getByText('1 to 3 days')).toBeInTheDocument()
  })
  it('explains an empty list of delivery options', async () => {
    const user = userEvent.setup()
    const h = harness(cartOf(), {
      shippingRates: vi.fn().mockResolvedValue({ ...rates(), rates: [] }),
    })
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await screen.findByLabelText('Phone number')
    await user.selectOptions(screen.getByLabelText('District'), 'Bandarban')
    expect(await screen.findByText(/does not deliver to Bandarban/)).toBeInTheDocument()
  })
  it('lists 64 districts, with Bengali labels on /bn', async () => {
    state.locale = 'bn'
    const h = harness(cartOf())
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    const select = await screen.findByLabelText('জেলা')
    expect(within(select).getAllByRole('option')).toHaveLength(65)
    expect(within(select).getByRole('option', { name: 'ঢাকা' })).toHaveValue('Dhaka')
  })
  it('focuses the first invalid field and says what is wrong', async () => {
    const user = userEvent.setup()
    const h = harness(cartOf())
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await screen.findByLabelText('Phone number')
    await user.type(screen.getByLabelText('Phone number'), '12345')
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    expect(
      await screen.findByText(/does not look right. Use a Bangladesh mobile/),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Phone number')).toHaveFocus()
    expect(h.api.checkout).not.toHaveBeenCalled()
  })
  it('sends one request for a double click, with the phone in E.164, and goes to the order', async () => {
    const user = userEvent.setup()
    let release!: (v: unknown) => void
    const checkout = vi.fn(() => new Promise((r) => (release = r)))
    const h = harness(cartOf(), { shippingRates: vi.fn().mockResolvedValue(rates()), checkout })
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await screen.findByLabelText('Phone number')
    await fill(user)
    await screen.findByRole('radio', { name: /Standard/ })
    expect(screen.getByRole('checkbox', { name: /WhatsApp/ })).not.toBeChecked()
    const button = screen.getByRole('button', { name: 'Place order' })
    await user.dblClick(button)
    await waitFor(() => expect(checkout).toHaveBeenCalledTimes(1))
    const [token, key, body] = checkout.mock.calls[0] as unknown as [
      string,
      string,
      { contact: { phone: string }; shippingAddress: object },
    ]
    expect(token).toBe('tok')
    expect(key).toMatch(/^[0-9a-f-]{36}$/)
    expect(body.contact.phone).toBe('+8801712345678')
    expect(body.shippingAddress).toMatchObject({ district: 'Dhaka', phone: '+8801712345678' })
    expect(body).toMatchObject({ paymentMethod: 'cod', shippingRateId: 'r1', whatsappOptIn: false })
    await act(async () =>
      release({
        order: { id: 'ord_1', paymentMethod: 'cod' },
        payment: { redirectUrl: null },
        accessToken: 'secret-access',
      }),
    )
    await waitFor(() => expect(state.push).toHaveBeenCalledWith('/order/ord_1'))
    // The order's access token is kept per order id, for 7 days, in localStorage only.
    expect(JSON.parse(localStorage.getItem('haatbase.orders.pk_test_x') ?? '{}').ord_1.token).toBe(
      'secret-access',
    )
    expect(window.location.href).not.toContain('secret-access')
    expect(h.tokens.get()).toBeNull() // the cart token is dropped
  })
  it('after a lost connection says it does not know, and the next press re-sends the same key', async () => {
    const user = userEvent.setup()
    const checkout = vi
      .fn()
      .mockRejectedValueOnce(err(0, 'NETWORK_ERROR'))
      .mockResolvedValue({
        order: { id: 'o', paymentMethod: 'cod' },
        payment: {},
        accessToken: 't',
      })
    const h = harness(cartOf(), { shippingRates: vi.fn().mockResolvedValue(rates()), checkout })
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await screen.findByLabelText('Phone number')
    await fill(user)
    await screen.findByRole('radio', { name: /Standard/ })
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    expect(
      await screen.findByText(/do not know yet whether your order went through/),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    await waitFor(() => expect(checkout).toHaveBeenCalledTimes(2))
    expect(checkout.mock.calls[1]?.[1]).toBe(checkout.mock.calls[0]?.[1])
  })
  it('sends the shopper back to the cart when lines are invalid', async () => {
    const user = userEvent.setup()
    const checkout = vi.fn().mockRejectedValue(
      err(409, 'CART_INVALID', {
        lines: [{ lineId: 'l1', variantId: 'v1', code: 'OUT_OF_STOCK', available: 0 }],
      }),
    )
    const h = harness(cartOf(), { shippingRates: vi.fn().mockResolvedValue(rates()), checkout })
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await screen.findByLabelText('Phone number')
    await fill(user)
    await screen.findByRole('radio', { name: /Standard/ })
    await user.click(screen.getByRole('button', { name: 'Place order' }))
    await waitFor(() => expect(state.push).toHaveBeenCalledWith('/cart'))
    expect(
      JSON.parse(sessionStorage.getItem('haatbase.checkout-flash') ?? '{}').lines,
    ).toHaveLength(1)
  })
  it('keeps the form after a reload and shows read only / maintenance messages', async () => {
    const user = userEvent.setup()
    const h = harness(cartOf())
    const { unmount } = render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await user.type(await screen.findByLabelText('Full name'), 'Rahim')
    unmount()
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed={null} />))
    await waitFor(() => expect(screen.getByLabelText('Full name')).toHaveValue('Rahim'))
    cleanup()
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed="maintenance" />))
    expect(screen.getByText(/down for maintenance/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Place order' })).toBeNull()
    cleanup()
    render(h.wrap(<CheckoutForm paymentMethods={methods} closed="read_only" />))
    expect(screen.getByText(/not taking orders/)).toBeInTheDocument()
  })
})

describe('CodeEntry', () => {
  const order = {
    id: 'o1',
    number: 1001,
    phone: '+8801712345678',
    placedAt: '2026-12-03T00:00:00Z',
    shippingAddress: { phone: '+8801712345678' },
  } as unknown as Order
  const setup = (api: Record<string, unknown>, testMode = false) => {
    const onOrder = vi.fn()
    const onStale = vi.fn()
    const h = harness(null)
    render(
      h.wrap(
        <CodeEntry
          order={order}
          orderToken="ot"
          api={api as never}
          testMode={testMode}
          onOrder={onOrder}
          onStale={onStale}
        />,
      ),
    )
    return { onOrder, onStale }
  }
  it('accepts Bengali digits and hands over the confirmed order', async () => {
    const confirmOrder = vi.fn().mockResolvedValue({ ...order, confirmationStatus: 'confirmed' })
    const { onOrder } = setup({ confirmOrder, resendCode: vi.fn() })
    const input = screen.getByLabelText('Confirmation code')
    expect(input).toHaveAttribute('autocomplete', 'one-time-code')
    await userEvent.type(input, '১২৩ ৪৫৬{enter}')
    await waitFor(() => expect(confirmOrder).toHaveBeenCalledWith('o1', 'ot', '123456'))
    expect(onOrder).toHaveBeenCalled()
  })
  it('refuses a code that is not 6 digits without asking the API', async () => {
    const confirmOrder = vi.fn()
    setup({ confirmOrder, resendCode: vi.fn() })
    await userEvent.type(screen.getByLabelText('Confirmation code'), '12{enter}')
    expect(await screen.findByText('The code has 6 digits.')).toBeInTheDocument()
    expect(confirmOrder).not.toHaveBeenCalled()
  })
  it.each([
    ['OTP_INVALID', 400, 'That code is not right', false],
    ['OTP_EXPIRED', 400, 'expired or was already used', false],
    ['OTP_ATTEMPTS_EXCEEDED', 429, 'will call you', true],
    ['ORDER_NOT_PENDING', 409, 'can no longer be confirmed', true],
    ['ORDER_NOT_AWAITING_CONFIRMATION', 409, 'does not need a code', true],
  ])('maps %s', async (code, status, text, stale) => {
    const confirmOrder = vi.fn().mockRejectedValue(err(status, code))
    const { onStale } = setup({ confirmOrder, resendCode: vi.fn() })
    await userEvent.type(screen.getByLabelText('Confirmation code'), '123456{enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(onStale.mock.calls.length > 0).toBe(stale)
  })
  it('says codes only reach verified recipients in test mode', () => {
    setup({ confirmOrder: vi.fn(), resendCode: vi.fn() }, true)
    expect(screen.getByText(/verified test recipients/)).toBeInTheDocument()
  })
  it('resend waits for the countdown from the API', async () => {
    const resendCode = vi
      .fn()
      .mockRejectedValueOnce(err(429, 'RATE_LIMITED', { retryAfterSeconds: 42 }))
    setup({ confirmOrder: vi.fn(), resendCode })
    // placed long ago: ready at once
    const button = screen.getByRole('button', { name: 'Send a new code' })
    await userEvent.click(button)
    expect(await screen.findByRole('button', { name: 'Send a new code (42s)' })).toBeDisabled()
  })
  it('works out the first wait and the retry-after', () => {
    const now = Date.parse('2026-12-03T00:00:20Z')
    expect(initialWait('2026-12-03T00:00:00Z', now)).toBe(40)
    expect(initialWait('2026-12-02T00:00:00Z', now)).toBe(0)
    expect(waitFrom(err(429, 'X', { retryAfterSeconds: 12 }))).toBe(12)
    expect(waitFrom(err(429, 'X', undefined, 7))).toBe(7)
    expect(waitFrom(err(429, 'X'))).toBe(60)
    expect(waitFrom(err(500, 'X'))).toBeNull()
  })
})

describe('TrackForm', () => {
  const tracked = {
    number: 1001,
    status: 'shipped',
    paymentStatus: 'unpaid',
    paymentMethod: 'cod',
    subtotal: 90000,
    discountTotal: 0,
    shippingTotal: 6000,
    taxTotal: 0,
    grandTotal: 96000,
    placedAt: '2026-12-03T00:00:00Z',
    timeline: [
      { type: 'status', status: 'shipped', message: null, createdAt: '2026-12-03T01:00:00Z' },
    ],
    shipments: [
      {
        courier: 'Pathao',
        trackingNumber: 'T1',
        trackingUrl: 'javascript:alert(1)',
        status: 'in_transit',
        shippedAt: null,
        deliveredAt: null,
      },
    ],
  }
  it('normalises the phone, shows the order, and never links an unsafe tracking url', async () => {
    const trackOrder = vi.fn().mockResolvedValue(tracked)
    const h = harness(null, { trackOrder })
    render(h.wrap(<TrackForm />))
    await userEvent.type(screen.getByLabelText('Order number'), '#১০০১')
    await userEvent.type(screen.getByLabelText('Phone number'), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: 'Track order' }))
    await waitFor(() => expect(trackOrder).toHaveBeenCalledWith('1001', '+8801712345678'))
    expect(await screen.findByRole('heading', { name: 'Order #1001' })).toBeInTheDocument()
    expect(screen.getByText('Pathao')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Track this shipment/ })).toBeNull()
  })
  it('gives one message for any mismatch and explains the limits', async () => {
    const h = harness(null, { trackOrder: vi.fn().mockRejectedValue(err(404, 'ORDER_NOT_FOUND')) })
    render(h.wrap(<TrackForm />))
    await userEvent.type(screen.getByLabelText('Order number'), '9999')
    await userEvent.type(screen.getByLabelText('Phone number'), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: 'Track order' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'could not find an order with that number and phone',
    )
    expect(screen.getByText(/number of tries is limited/)).toBeInTheDocument()
  })
  it('checks the fields first', async () => {
    const h = harness(null)
    render(h.wrap(<TrackForm />))
    await userEvent.click(screen.getByRole('button', { name: 'Track order' }))
    expect(screen.getByLabelText('Order number')).toHaveFocus()
    expect(screen.getByText('Type the order number, for example 1001.')).toBeInTheDocument()
  })
  it('explains the per-IP limit', async () => {
    const h = harness(null, {
      trackOrder: vi.fn().mockRejectedValue(err(429, 'RATE_LIMITED', undefined, 300)),
    })
    render(h.wrap(<TrackForm />))
    await userEvent.type(screen.getByLabelText('Order number'), '1')
    await userEvent.type(screen.getByLabelText('Phone number'), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: 'Track order' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many tries from your connection.',
    )
  })
})

describe('RecoverView', () => {
  it('waits for a button press, removes the token from the address, then stores the new cart token', async () => {
    window.history.replaceState(null, '', '/en/cart/recover?token=abc123')
    const recover = vi.fn().mockResolvedValue({ cart: cartOf(), token: 'fresh' })
    const h = harness(null, { recover })
    render(h.wrap(<RecoverView />))
    const button = await screen.findByRole('button', { name: 'Restore my cart' })
    expect(window.location.search).toBe('')
    expect(recover).not.toHaveBeenCalled()
    await userEvent.click(button)
    await waitFor(() => expect(recover).toHaveBeenCalledWith('abc123'))
    expect(h.tokens.get()).toBe('fresh')
    expect(state.push).toHaveBeenCalledWith('/cart')
  })
  it('explains a link that was used already', async () => {
    window.history.replaceState(null, '', '/en/cart/recover?token=used')
    const h = harness(null, {
      recover: vi.fn().mockRejectedValue(err(400, 'RECOVERY_TOKEN_INVALID')),
    })
    render(h.wrap(<RecoverView />))
    await userEvent.click(await screen.findByRole('button', { name: 'Restore my cart' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already used, has expired')
    expect(h.tokens.get()).toBeNull()
  })
  it('says there is nothing to restore when the token is missing', async () => {
    window.history.replaceState(null, '', '/en/cart/recover')
    const h = harness(null)
    render(h.wrap(<RecoverView />))
    expect(await screen.findByText('This link has no cart in it')).toBeInTheDocument()
  })
})
