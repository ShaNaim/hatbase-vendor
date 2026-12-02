// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DevelopersPanel, describeKeysFailure } from './developers-panel'
import { EnvSwitch } from './env-switch'
import { LoginForm, describeLoginFailure } from './login-form'

const navigate = vi.fn()
const reload = vi.fn()
vi.mock('@/lib/navigate', () => ({ navigate: (p: string) => navigate(p), reload: () => reload() }))

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

beforeEach(() => {
  navigate.mockReset()
  reload.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

describe('describeLoginFailure', () => {
  it('has a useful message for each case', () => {
    expect(describeLoginFailure(401, 'INVALID_CREDENTIALS').title).toMatch(/Email or password/)
    expect(describeLoginFailure(403, 'TENANT_SUSPENDED').title).toMatch(/suspended/)
    expect(describeLoginFailure(403, 'OTHER').title).toMatch(/not allowed/)
    expect(describeLoginFailure(429, 'RATE_LIMITED', 600).body).toMatch(/10 minute/)
    expect(describeLoginFailure(429, 'RATE_LIMITED').body).toMatch(/few minutes/)
    expect(describeLoginFailure(502, 'NETWORK_ERROR').title).toMatch(/Could not reach/)
  })
})

describe('LoginForm', () => {
  it('signs in and goes to the safe next path from the handler', async () => {
    const fetchMock = vi.fn(async () => json({ ok: true, next: '/admin/developers' }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<LoginForm next="/admin/developers" />)
    await user.type(screen.getByLabelText('Email'), 'm@x.example')
    await user.type(screen.getByLabelText('Password'), 'pw')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/admin/developers'))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/admin/api/login')
    expect(JSON.parse(init.body as string)).toMatchObject({
      email: 'm@x.example',
      next: '/admin/developers',
    })
  })

  it('shows the 429 wait, keeps the email and focuses the message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: { code: 'RATE_LIMITED', retryAfter: 900 } }, 429)),
    )
    const user = userEvent.setup()
    render(<LoginForm next="/admin" defaultEmail="a@b.co" />)
    await user.type(screen.getByLabelText('Password'), 'pw')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/15 minute/)
    await waitFor(() => expect(alert).toHaveFocus())
    expect(screen.getByLabelText('Email')).toHaveValue('a@b.co')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('handles a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('x')))
    const user = userEvent.setup()
    render(<LoginForm next="/admin" />)
    await user.type(screen.getByLabelText('Email'), 'a@b.co')
    await user.type(screen.getByLabelText('Password'), 'pw')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Could not reach the platform.')).toBeInTheDocument()
  })
})

describe('EnvSwitch', () => {
  it('disables live and says why when the store is not approved', () => {
    render(<EnvSwitch env="test" liveModeStatus="requested" />)
    expect(screen.getByRole('button', { name: /live mode/ })).toBeDisabled()
    expect(screen.getByText(/waiting for approval/)).toBeInTheDocument()
  })
  it('switches when approved', async () => {
    const fetchMock = vi.fn(async () => json({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<EnvSwitch env="test" liveModeStatus="approved" />)
    await user.click(screen.getByRole('button', { name: /Switch to live/ }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(
      JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string),
    ).toEqual({ env: 'live' })
  })
})

const keys = [
  {
    id: 'k1',
    type: 'publishable',
    env: 'test',
    name: 'Browser',
    prefix: 'pk_test_ab',
    status: 'active',
    key: 'pk_test_abcdef',
  },
  { id: 'k2', type: 'secret', env: 'test', name: 'Server', prefix: 'sk_test_cd', status: 'active' },
  {
    id: 'k3',
    type: 'secret',
    env: 'live',
    name: 'Live server',
    prefix: 'sk_live_ef',
    status: 'active',
  },
]

describe('DevelopersPanel', () => {
  it('shows publishable keys in full, masks secrets, and offers Reveal only for the test secret key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ data: keys })),
    )
    render(<DevelopersPanel />)
    expect(await screen.findByText('pk_test_abcdef')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Reveal/ })).toHaveLength(1)
    expect(screen.getByText(/^sk_test_cd•+/)).toBeInTheDocument()
    expect(screen.getByText(/^sk_live_ef•+/)).toBeInTheDocument()
    expect(screen.getByText(/shown once/)).toBeInTheDocument()
  })

  it('reveals into state only, then hides again', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      String(url).endsWith('/reveal')
        ? json({ data: { id: 'k2', key: 'sk_test_SECRET123' } })
        : json({ data: keys }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<DevelopersPanel />)
    await user.click(await screen.findByRole('button', { name: /Reveal/ }))
    expect(await screen.findByText('sk_test_SECRET123')).toBeInTheDocument()
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain('SECRET123')
    expect(fetchMock).toHaveBeenCalledWith(
      '/admin/api/api-keys/k2/reveal',
      expect.objectContaining({ method: 'POST' }),
    )
    await user.click(screen.getByRole('button', { name: /Hide/ }))
    expect(screen.queryByText('sk_test_SECRET123')).toBeNull()
    expect(screen.getByText(/^sk_test_cd•+/)).toBeInTheDocument()
  })

  it('copies both keys as .env.local lines', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/reveal')
          ? json({ data: { id: 'k2', key: 'sk_test_SECRET123' } })
          : json({ data: keys }),
      ),
    )
    const user = userEvent.setup()
    const write = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: write },
      configurable: true,
    })
    render(<DevelopersPanel />)
    await user.click(await screen.findByRole('button', { name: /Reveal/ }))
    await user.click(await screen.findByRole('button', { name: /Copy as .env.local/ }))
    expect(write).toHaveBeenCalledWith(
      'NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY=pk_test_abcdef\nHAATBASE_SECRET_KEY=sk_test_SECRET123',
    )
  })

  it('shows a plain message for 403 and a sign-in link for 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: { code: 'FORBIDDEN' } }, 403)),
    )
    const { unmount } = render(<DevelopersPanel />)
    expect(await screen.findByText(/do not have permission/)).toBeInTheDocument()
    unmount()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: {} }, 401)),
    )
    render(<DevelopersPanel />)
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('reports a failed reveal on the key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/reveal')
          ? json({ error: { message: 'nope' } }, 403)
          : json({ data: keys }),
      ),
    )
    const user = userEvent.setup()
    render(<DevelopersPanel />)
    await user.click(await screen.findByRole('button', { name: /Reveal/ }))
    expect(await screen.findByText(/permission to reveal/)).toBeInTheDocument()
  })

  it('describeKeysFailure covers the statuses', () => {
    expect(describeKeysFailure(429).title).toMatch(/Too many/)
    expect(describeKeysFailure(0).title).toMatch(/Could not load/)
  })
})
