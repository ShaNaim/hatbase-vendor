// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
