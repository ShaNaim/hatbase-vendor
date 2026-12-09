// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { settingsMe, storeSettings } from '@/test/settings-fixtures'
import { SettingsFrame } from './settings-frame'
import { StoreSettingsView } from './store-settings'

vi.mock('next/navigation', async () => (await import('@/test/nav-mock')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

describe('SettingsFrame', () => {
  it('lists only the sections the role can read, in a side list and a select', async () => {
    mockStaffApi(settingsMe(['store:read', 'notifications:read']))
    renderAdmin(
      <SettingsFrame current="store">
        <p>Body</p>
      </SettingsFrame>,
    )
    const nav = await screen.findByRole('navigation', { name: 'Settings' })
    await waitFor(() => expect(nav.querySelectorAll('a')).toHaveLength(7))
    const names = [...nav.querySelectorAll('a')].map((a) => a.textContent)
    expect(names).toEqual([
      'Store',
      'Branding',
      'Policies',
      'Pages',
      'Payments',
      'Notifications',
      'Test recipients',
    ])
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('Store')
    expect(screen.getByLabelText('Settings section')).toHaveValue('/admin/settings/store')
  })

  it('says so instead of showing a section the role cannot read', async () => {
    mockStaffApi(settingsMe(['orders:read']))
    renderAdmin(
      <SettingsFrame current="staff">
        <p>Secret body</p>
      </SettingsFrame>,
    )
    expect(await screen.findByText(/cannot view these settings/)).toBeInTheDocument()
    expect(screen.queryByText('Secret body')).toBeNull()
  })
})

describe('StoreSettingsView', () => {
  it('shows the stored values and saves whole sections with a toast', async () => {
    const calls = mockStaffApi({
      ...settingsMe(),
      'GET /admin/api/store': () => ({ body: { data: storeSettings() } }),
      'PATCH /admin/api/store': () => ({ body: { data: storeSettings() } }),
    })
    const user = userEvent.setup()
    renderAdmin(<StoreSettingsView />)
    const tagline = await screen.findByLabelText('Tagline')
    expect(tagline).toHaveValue('Clay and cloth')
    await user.clear(screen.getByLabelText(/^Announcement text/))
    await user.type(screen.getByLabelText(/^Announcement text/), 'Pohela Boishakh')
    await user.click(screen.getByRole('button', { name: 'Save store settings' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    const body = calls.find((c) => c.method === 'PATCH')?.body as Record<string, unknown>
    expect(body.announcementBar).toEqual({ enabled: true, text: 'Pohela Boishakh', url: null })
    expect(body).not.toHaveProperty('name')
    expect(await screen.findByText('Store settings saved.')).toBeInTheDocument()
  })

  it('does not call the API for an invalid form, and focuses the first error', async () => {
    const calls = mockStaffApi({
      ...settingsMe(),
      'GET /admin/api/store': () => ({ body: { data: storeSettings() } }),
    })
    const user = userEvent.setup()
    renderAdmin(<StoreSettingsView />)
    const email = await screen.findByLabelText('Email')
    await user.clear(email)
    await user.type(email, 'nope')
    await user.click(screen.getByRole('button', { name: 'Save store settings' }))
    expect(await screen.findByText(/must look like name@example.com/)).toBeInTheDocument()
    await waitFor(() => expect(email).toHaveFocus())
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
  })

  it('is read only without store:write', async () => {
    mockStaffApi({
      ...settingsMe(['store:read']),
      'GET /admin/api/store': () => ({ body: { data: storeSettings() } }),
    })
    renderAdmin(<StoreSettingsView />)
    const tagline = await screen.findByLabelText('Tagline')
    await waitFor(() => expect(tagline).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Save store settings' })).toBeDisabled()
    expect(screen.getByText(/can read the store settings but not change them/)).toBeInTheDocument()
  })

  it('hides the Bengali fields with a note when the plan has no translations', async () => {
    mockStaffApi(
      { ...settingsMe(), 'GET /admin/api/store': () => ({ body: { data: storeSettings() } }) },
      { 'multi_language.enabled': false },
    )
    renderAdmin(<StoreSettingsView />)
    expect(await screen.findByText(/Bengali text is not part of your plan/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Tagline (Bengali)')).toBeNull()
  })

  it('lists what the platform fixes, as text and not as inputs', async () => {
    mockStaffApi({
      ...settingsMe(),
      'GET /admin/api/store': () => ({ body: { data: storeSettings() } }),
    })
    renderAdmin(<StoreSettingsView />)
    expect(await screen.findByText('Set by the platform')).toBeInTheDocument()
    expect(screen.getByText('Asia/Dhaka')).toBeInTheDocument()
    expect(screen.queryByLabelText('Time zone')).toBeNull()
  })
})
