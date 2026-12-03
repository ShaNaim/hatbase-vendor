// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient } from '@tanstack/react-query'
import type * as NextIntl from 'next-intl'
import en from '../../messages/en.json'
import { AccountShell } from '@/components/account/account-shell'
import {
  ForgotForm,
  LoginForm,
  RegisterForm,
  ResetForm,
  VerifyEmailForm,
} from '@/components/account/auth-forms'
import { OrdersView } from '@/components/account/orders-view'
import { WishlistHeart } from '@/components/account/wishlist-heart'
import { createAuthStore } from '@/features/account/auth-state'
import { CartController, type CartApi } from '@/features/cart/controller'
import { CartProvider } from '@/features/cart/provider'
import { createTokenStore } from '@/features/cart/token-store'
import { HaatbaseError } from '@/lib/haatbase/errors'

type Intl = typeof NextIntl
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), path: '/product/pot' }))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: Record<string, unknown>) => (
    <a href={`/en${href as string}`} {...rest}>
      {children as string}
    </a>
  ),
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  usePathname: () => nav.path,
}))
vi.mock('next-intl', async () => {
  const actual = await vi.importActual<Intl>('next-intl')
  return {
    ...actual,
    useLocale: () => 'en',
    useTranslations: (namespace: string) =>
      actual.createTranslator({ locale: 'en', messages: en, namespace } as never),
  }
})

const memoryStorage = () => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

function harness(
  over: {
    signedIn?: boolean
    wishlist?: boolean
    accountApi?: object
    authApi?: object
    signIn?: unknown
  } = {},
) {
  const tokens = createTokenStore('pk_test_x', memoryStorage(), null)
  const signedIn = over.signedIn ?? false
  const auth = createAuthStore({
    cookie: () => (signedIn ? 'hb_c_hint=Rahim' : ''),
    channel: null,
    target: null,
  })
  const session = {
    signIn: vi.fn(
      (over.signIn ?? (async () => ({ customer: {}, next: '/account' }))) as (
        ...a: unknown[]
      ) => Promise<unknown>,
    ),
    signOut: vi.fn(async () => undefined),
    refreshHint: vi.fn(),
  }
  const authApi = {
    requestOtp: vi.fn(async () => undefined),
    forgotPassword: vi.fn(async () => undefined),
    resetPassword: vi.fn(async () => undefined),
    verifyEmail: vi.fn(async () => undefined),
    ...over.authApi,
  }
  const accountApi = { ...over.accountApi }
  const api = {} as CartApi
  const override = {
    publishableKey: 'pk_test_x',
    api: api as never,
    controller: new CartController({ api, tokens }),
    tokens,
    queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    auth,
    signedIn,
    session: session as never,
    authApi: authApi as never,
    accountApi: accountApi as never,
  }
  const wrap = (ui: React.ReactNode) => (
    <CartProvider override={override} features={{ wishlist: over.wishlist ?? true }}>
      {ui}
    </CartProvider>
  )
  return { session, authApi, accountApi, wrap, auth }
}

afterEach(() => {
  cleanup()
  nav.push.mockReset()
  nav.replace.mockReset()
  nav.path = '/product/pot'
})

describe('sign in', () => {
  it('signs in with an email, then goes where the server said', async () => {
    const h = harness({ signIn: async () => ({ customer: {}, next: '/account/orders' }) })
    render(h.wrap(<LoginForm next="/account/orders" />))
    await userEvent.type(screen.getByLabelText('Email or phone number'), 'r@x.example')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/account/orders'))
    expect(h.session.signIn).toHaveBeenCalledWith(
      { kind: 'login', email: 'r@x.example', password: 'secret-password' },
      '/account/orders',
    )
  })
  it('turns a phone into E.164, including Bengali digits', async () => {
    const h = harness()
    render(h.wrap(<LoginForm />))
    await userEvent.type(screen.getByLabelText('Email or phone number'), '০১৭১২৩৪৫৬৭৮')
    await userEvent.type(screen.getByLabelText('Password'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(h.session.signIn).toHaveBeenCalled())
    expect(h.session.signIn.mock.calls[0]?.[0]).toMatchObject({
      kind: 'login',
      phone: '+8801712345678',
    })
  })
  it('explains a wrong password and stays', async () => {
    const h = harness({
      signIn: async () => {
        throw new HaatbaseError({ status: 401, code: 'INVALID_CREDENTIALS', message: 'x' })
      },
    })
    render(h.wrap(<LoginForm />))
    await userEvent.type(screen.getByLabelText('Email or phone number'), 'r@x.example')
    await userEvent.type(screen.getByLabelText('Password'), 'nope')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText(/not right/)).toBeInTheDocument()
    expect(nav.replace).not.toHaveBeenCalled()
  })
  it('does not send anything for an invalid identifier', async () => {
    const h = harness()
    render(h.wrap(<LoginForm />))
    await userEvent.type(screen.getByLabelText('Email or phone number'), '12')
    await userEvent.type(screen.getByLabelText('Password'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(
      await screen.findByText(/Type your email address or a Bangladesh mobile/),
    ).toBeInTheDocument()
    expect(h.session.signIn).not.toHaveBeenCalled()
  })
  it('asks for a code on WhatsApp, directly, then signs in with it', async () => {
    const h = harness()
    render(h.wrap(<LoginForm />))
    await userEvent.click(screen.getByRole('tab', { name: 'Code on WhatsApp' }))
    await userEvent.type(screen.getByLabelText('Phone number'), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: 'Send me a code' }))
    expect(await screen.findByText(/We sent a code to \+8801712345678/)).toBeInTheDocument()
    expect(h.authApi.requestOtp).toHaveBeenCalledWith('+8801712345678')
    // A new code cannot be asked for at once.
    expect(screen.getByRole('button', { name: 'Send a new code' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Code'), '123456')
    await userEvent.type(screen.getByLabelText(/Your name/), 'Rahim')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with the code' }))
    await waitFor(() => expect(h.session.signIn).toHaveBeenCalled())
    expect(h.session.signIn.mock.calls[0]?.[0]).toEqual({
      kind: 'otp/verify',
      phone: '+8801712345678',
      code: '123456',
      name: 'Rahim',
    })
  })
  it('says so when codes are rate limited and starts the wait', async () => {
    const h = harness({
      authApi: {
        requestOtp: async () => {
          throw new HaatbaseError({
            status: 429,
            code: 'RATE_LIMITED',
            message: 'x',
            retryAfter: 42,
          })
        },
      },
    })
    render(h.wrap(<LoginForm />))
    await userEvent.click(screen.getByRole('tab', { name: 'Code on WhatsApp' }))
    await userEvent.type(screen.getByLabelText('Phone number'), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: 'Send me a code' }))
    expect(await screen.findByText(/Please wait 42 seconds/)).toBeInTheDocument()
  })
})

describe('register', () => {
  it('needs an email or a phone, and a long enough password', async () => {
    const h = harness()
    render(h.wrap(<RegisterForm />))
    await userEvent.type(screen.getByLabelText('Full name'), 'Rahim')
    await userEvent.type(screen.getByLabelText('Password'), 'short')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(
      await screen.findByText('Give an email address, a phone number, or both.'),
    ).toBeInTheDocument()
    expect(screen.getByText('The password needs at least 10 characters.')).toBeInTheDocument()
    expect(h.session.signIn).not.toHaveBeenCalled()
  })
  it('registers with consent, in the page language, and passes next on', async () => {
    const h = harness()
    render(h.wrap(<RegisterForm next="/checkout" />))
    await userEvent.type(screen.getByLabelText('Full name'), 'Rahim Uddin')
    await userEvent.type(screen.getByLabelText('Email'), 'r@x.example')
    await userEvent.type(screen.getByLabelText(/Phone number/), '01712345678')
    await userEvent.type(screen.getByLabelText('Password'), 'long-enough-1')
    await userEvent.click(screen.getByLabelText('The shop may message me on WhatsApp'))
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(h.session.signIn).toHaveBeenCalled())
    expect(h.session.signIn.mock.calls[0]).toEqual([
      {
        kind: 'register',
        name: 'Rahim Uddin',
        password: 'long-enough-1',
        email: 'r@x.example',
        phone: '+8801712345678',
        acceptsMarketing: false,
        whatsappOptIn: true,
        locale: 'en',
      },
      '/checkout',
    ])
  })
  it('only offers WhatsApp consent when there is a phone', async () => {
    render(harness().wrap(<RegisterForm />))
    expect(screen.getByLabelText('The shop may message me on WhatsApp')).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Phone number/), '01712345678')
    expect(screen.getByLabelText('The shop may message me on WhatsApp')).toBeEnabled()
  })
})

describe('forgot, reset and verify', () => {
  it('asks for a reset with a return address on this site and gives the same answer always', async () => {
    const h = harness()
    render(h.wrap(<ForgotForm />))
    await userEvent.type(screen.getByLabelText('Email'), 'r@x.example')
    await userEvent.click(screen.getByRole('button', { name: 'Send the link' }))
    expect(await screen.findByText(/If that email belongs to an account/)).toBeInTheDocument()
    expect(h.authApi.forgotPassword).toHaveBeenCalledWith(
      'r@x.example',
      `${window.location.origin}/en/account/reset`,
    )
  })
  it('resets with a pasted code when there is no link', async () => {
    const h = harness()
    render(h.wrap(<ResetForm />))
    await userEvent.type(screen.getByLabelText('Code from the email'), 'abc123')
    await userEvent.type(screen.getByLabelText('Password'), 'brand-new-password')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText(/Your password is changed/)).toBeInTheDocument()
    expect(h.authApi.resetPassword).toHaveBeenCalledWith('abc123', 'brand-new-password')
  })
  it('resets with the token from the link, hides it, and takes it out of the address', async () => {
    const h = harness()
    render(h.wrap(<ResetForm token="from-link" />))
    expect(screen.queryByLabelText('Code from the email')).toBeNull()
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/account/reset'))
    await userEvent.type(screen.getByLabelText('Password'), 'brand-new-password')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() =>
      expect(h.authApi.resetPassword).toHaveBeenCalledWith('from-link', 'brand-new-password'),
    )
  })
  it('shows the code box again when the link is no longer valid', async () => {
    const h = harness({
      authApi: {
        resetPassword: async () => {
          throw new HaatbaseError({ status: 400, code: 'TOKEN_INVALID', message: 'x' })
        },
      },
    })
    render(h.wrap(<ResetForm token="old" />))
    await userEvent.type(screen.getByLabelText('Password'), 'brand-new-password')
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText(/not valid any more/)).toBeInTheDocument()
    expect(screen.getByLabelText('Code from the email')).toBeInTheDocument()
  })
  it('verifies once by itself from a link, and by a pasted code otherwise', async () => {
    const h = harness()
    const { unmount } = render(h.wrap(<VerifyEmailForm token="from-link" />))
    expect(await screen.findByText('Your email is verified. Thank you!')).toBeInTheDocument()
    expect(h.authApi.verifyEmail).toHaveBeenCalledTimes(1)
    expect(h.authApi.verifyEmail).toHaveBeenCalledWith('from-link')
    unmount()
    const again = harness()
    render(again.wrap(<VerifyEmailForm />))
    expect(again.authApi.verifyEmail).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Code from the email'), 'pasted')
    await userEvent.click(screen.getByRole('button', { name: 'Verify email' }))
    expect(await screen.findByText('Your email is verified. Thank you!')).toBeInTheDocument()
    expect(again.authApi.verifyEmail).toHaveBeenCalledWith('pasted')
  })
})

describe('the wishlist heart', () => {
  it('sends a signed-out shopper to sign-in and back to the page', async () => {
    nav.path = '/product/pot'
    render(harness({ signedIn: false }).wrap(<WishlistHeart productId="p1" title="Clay pot" />))
    await userEvent.click(screen.getByRole('button', { name: 'Sign in to save Clay pot' }))
    expect(nav.push).toHaveBeenCalledWith('/account/login?next=%2Fproduct%2Fpot')
  })
  it('is not there when the plan has no wishlist, and makes no request', () => {
    const h = harness({ signedIn: true, wishlist: false })
    render(h.wrap(<WishlistHeart productId="p1" title="Clay pot" />))
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('shows what is saved and adds and removes with the answer awaited', async () => {
    const wishlist = vi.fn(async () => ({
      data: [{ productId: 'p1' }],
      pageInfo: { hasMore: false, nextCursor: null },
    }))
    const add = vi.fn(async () => undefined)
    const remove = vi.fn(async () => undefined)
    const h = harness({
      signedIn: true,
      accountApi: { wishlist, addToWishlist: add, removeFromWishlist: remove },
    })
    render(
      h.wrap(
        <>
          <WishlistHeart productId="p1" title="Saved pot" />
          <WishlistHeart productId="p2" title="New pot" />
        </>,
      ),
    )
    const saved = await screen.findByRole('button', { name: 'Remove Saved pot from your wishlist' })
    expect(saved).toHaveAttribute('aria-pressed', 'true')
    expect(wishlist).toHaveBeenCalledTimes(1) // both hearts share one request
    await userEvent.click(screen.getByRole('button', { name: 'Add New pot to your wishlist' }))
    await waitFor(() => expect(add).toHaveBeenCalledWith('p2'))
    expect(
      await screen.findByRole('button', { name: 'Remove New pot from your wishlist' }),
    ).toBeInTheDocument()
    await userEvent.click(saved)
    await waitFor(() => expect(remove).toHaveBeenCalledWith('p1'))
  })
  it('puts the heart back when the API says no', async () => {
    const h = harness({
      signedIn: true,
      accountApi: {
        wishlist: async () => ({ data: [], pageInfo: { hasMore: false, nextCursor: null } }),
        addToWishlist: async () => {
          throw new HaatbaseError({ status: 422, code: 'WISHLIST_FULL', message: 'x' })
        },
      },
    })
    render(h.wrap(<WishlistHeart productId="p1" title="Pot" />))
    const heart = await screen.findByRole('button', { name: 'Add Pot to your wishlist' })
    await userEvent.click(heart)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add Pot to your wishlist' })).toHaveAttribute(
        'aria-pressed',
        'false',
      ),
    )
  })
})

describe('the account frame and my orders', () => {
  it('sends the shopper to sign-in with a safe next when the session is gone', async () => {
    nav.path = '/account/orders'
    render(
      harness({ signedIn: false }).wrap(
        <AccountShell wishlist>
          <p>inside</p>
        </AccountShell>,
      ),
    )
    await waitFor(() =>
      expect(nav.replace).toHaveBeenCalledWith('/account/login?next=%2Faccount%2Forders'),
    )
  })
  it('shows the menu without the wishlist when the plan has none', () => {
    nav.path = '/account'
    render(
      harness({ signedIn: true }).wrap(
        <AccountShell wishlist={false}>
          <p>inside</p>
        </AccountShell>,
      ),
    )
    expect(screen.getByRole('link', { name: 'Orders' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Wishlist' })).toBeNull()
    expect(screen.getByText('inside')).toBeInTheDocument()
  })
  it('lists orders and loads more with the cursor', async () => {
    const row = (n: number) => ({
      id: `id-${n}`,
      number: 1000 + n,
      status: 'pending',
      paymentStatus: 'unpaid',
      paymentMethod: 'cod',
      currency: 'BDT',
      grandTotal: 120000,
      itemCount: 2,
      placedAt: '2026-12-03T00:00:00Z',
    })
    const orders = vi
      .fn()
      .mockResolvedValueOnce({ data: [row(1)], pageInfo: { hasMore: true, nextCursor: 'c1' } })
      .mockResolvedValueOnce({ data: [row(2)], pageInfo: { hasMore: false, nextCursor: null } })
    render(harness({ signedIn: true, accountApi: { orders } }).wrap(<OrdersView />))
    expect((await screen.findAllByText('Order #1001')).length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect((await screen.findAllByText('Order #1002')).length).toBeGreaterThan(0)
    expect(orders).toHaveBeenNthCalledWith(2, 'c1')
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
    expect(screen.getAllByRole('link', { name: /View order/ })[0]).toHaveAttribute(
      'href',
      '/en/account/orders/id-1',
    )
  })
  it('says there are no orders yet', async () => {
    const orders = async () => ({ data: [], pageInfo: { hasMore: false, nextCursor: null } })
    render(harness({ signedIn: true, accountApi: { orders } }).wrap(<OrdersView />))
    expect(await screen.findByText('You have not placed an order yet.')).toBeInTheDocument()
  })
})
