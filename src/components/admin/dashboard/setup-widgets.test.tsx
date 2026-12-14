// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { settingsMe } from '@/test/settings-fixtures'
import { LiveModeCard, SetupChecklist } from './setup-widgets'

vi.mock('next/navigation', async () => (await import('@/test/nav-mock')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

const onboarding = (done: boolean[]) => ({
  'GET /admin/api/onboarding': () => ({
    body: {
      data: {
        items: [
          { key: 'owner_activated', label: 'Activate the owner account', done: done[0] },
          { key: 'store_profile_completed', label: 'Complete the store profile', done: done[1] },
          { key: 'api_key_used', label: 'Use an API key', done: done[2] },
        ],
        progress: { done: done.filter(Boolean).length, total: 3 },
      },
    },
  }),
})
const perms = settingsMe(['store:read', 'store:write'])
const writes = (calls: { method: string }[]) => calls.filter((c) => c.method !== 'GET')

describe('SetupChecklist', () => {
  it('ticks done items and links the rest to the page that finishes them', async () => {
    mockStaffApi({ ...perms, ...onboarding([true, false, false]) })
    renderAdmin(<SetupChecklist />)
    expect(await screen.findByRole('heading', { name: 'Getting set up' })).toBeInTheDocument()
    expect(screen.getByText('1 of 3 steps done')).toBeInTheDocument()
    const items = within(screen.getByTestId('setup-checklist')).getAllByRole('listitem')
    expect(items[0]).toHaveAttribute('data-done', 'true')
    expect(items[0]).toHaveTextContent('(done)')
    expect(within(items[1]!).getByRole('link')).toHaveAttribute('href', '/admin/settings/store')
    expect(within(items[2]!).getByRole('link')).toHaveAttribute('href', '/admin/developers')
    expect(within(items[0]!).queryByRole('link')).toBeNull()
  })

  it('folds away, collapsed, when everything is done', async () => {
    mockStaffApi({ ...perms, ...onboarding([true, true, true]) })
    renderAdmin(<SetupChecklist />)
    const box = await screen.findByTestId('setup-checklist')
    expect(box.tagName).toBe('DETAILS')
    expect(box).not.toHaveAttribute('open')
    expect(screen.getByText('Getting set up: all 3 steps are done')).toBeInTheDocument()
  })

  it('shows nothing without store:read', async () => {
    const calls = mockStaffApi({
      ...settingsMe(['orders:read']),
      ...onboarding([false, false, false]),
    })
    renderAdmin(<SetupChecklist />)
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/auth/me'))).toBe(true))
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('setup-checklist')).toBeNull()
  })
})

describe('LiveModeCard', () => {
  const live = (status: string, request: unknown = null) => ({
    'GET /admin/api/live-mode': () => ({ body: { data: { status, request } } }),
  })
  it.each([
    ['not_requested', null, 'Live mode: off', true],
    [
      'requested',
      { status: 'pending', createdAt: '2026-12-10T00:00:00.000Z' },
      'Live mode: waiting for review',
      false,
    ],
    ['approved', { status: 'approved' }, 'Live mode: approved', false],
    [
      'rejected',
      { status: 'rejected', reviewNote: 'Add a phone' },
      'Live mode: not approved',
      true,
    ],
  ])('%s', async (status, request, title, canRequest) => {
    mockStaffApi({ ...perms, ...live(status, request) })
    renderAdmin(<LiveModeCard />)
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByTestId('live-mode')).toHaveAttribute('data-state', status)
    expect(!!screen.queryByRole('button', { name: 'Request live mode' })).toBe(canRequest)
  })

  it('opens a confirmation that says what happens, and closing it sends nothing', async () => {
    const calls = mockStaffApi({ ...perms, ...live('not_requested') })
    renderAdmin(<LiveModeCard />)
    await userEvent.click(await screen.findByRole('button', { name: 'Request live mode' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/The Haatbase team reviews the store/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Send the request' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(writes(calls)).toEqual([])
  })

  it('does not offer the request to a role that cannot write the store', async () => {
    mockStaffApi({ ...settingsMe(['store:read']), ...live('not_requested') })
    renderAdmin(<LiveModeCard />)
    await screen.findByRole('heading', { name: 'Live mode: off' })
    expect(screen.queryByRole('button', { name: 'Request live mode' })).toBeNull()
  })
})
