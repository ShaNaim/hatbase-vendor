// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { router } from '@/test/nav-mock'
import {
  PAGE_ID,
  pageRow,
  RATE_ID,
  rateRow,
  settingsMe,
  storeSettings,
  ZONE_ID,
  zoneRow,
} from '@/test/settings-fixtures'
import { BrandingView } from './branding-settings'
import { PageCreate, PagesList } from './pages-settings'
import { PoliciesView } from './policies-settings'
import { PaymentsView } from './payments-settings'
import { ShippingView } from './shipping-settings'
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

describe('BrandingView', () => {
  const media = (alt: string | null = 'Logo') => ({
    id: '33333333-3333-4333-8333-333333333333',
    purpose: 'store_asset',
    status: 'ready',
    url: 'http://files.example/logo.png',
    alt,
    renditions: {},
  })
  const MID = media().id

  it('shows each picture, saves its description, and removes it after asking', async () => {
    const calls = mockStaffApi({
      ...settingsMe(),
      'GET /admin/api/store': () => ({ body: { data: storeSettings({ logoMediaId: MID }) } }),
      [`GET /admin/api/media/${MID}`]: () => ({ body: { data: media() } }),
      [`PATCH /admin/api/media/${MID}`]: () => ({ body: { data: media('New') } }),
      'PATCH /admin/api/store': () => ({ body: { data: storeSettings() } }),
      [`DELETE /admin/api/media/${MID}`]: () => ({ status: 204 }),
    })
    const user = userEvent.setup()
    renderAdmin(<BrandingView />)
    expect(await screen.findByRole('img', { name: 'Logo' })).toHaveAttribute(
      'src',
      'http://files.example/logo.png',
    )
    expect(screen.getAllByText('No picture yet.')).toHaveLength(3)
    const alt = screen.getByLabelText('Description of the picture')
    await user.clear(alt)
    await user.type(alt, 'New')
    await user.click(screen.getByRole('button', { name: 'Save description' }))
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PATCH' && c.path.includes('/media/'))?.body).toEqual({
        alt: 'New',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Remove logo' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove logo' }),
    )
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH' && c.path === '/admin/api/store')?.body).toEqual({
      logoMediaId: null,
    })
  })

  it('offers no change to a role without media or store write', async () => {
    mockStaffApi({
      ...settingsMe(['store:read']),
      'GET /admin/api/store': () => ({ body: { data: storeSettings() } }),
    })
    renderAdmin(<BrandingView />)
    await waitFor(() => expect(screen.getAllByText(/cannot change the pictures/)).toHaveLength(4))
    expect(screen.queryByRole('button', { name: /Add logo/ })).toBeNull()
  })
})

describe('PoliciesView', () => {
  it('saves the four policies and Bengali translations together', async () => {
    const calls = mockStaffApi({
      ...settingsMe(),
      'GET /admin/api/store': () => ({ body: { data: storeSettings() } }),
      'PATCH /admin/api/store': () => ({ body: { data: storeSettings() } }),
    })
    const user = userEvent.setup()
    renderAdmin(<PoliciesView />)
    const privacy = await screen.findByLabelText('Privacy (English)')
    await user.type(privacy, '<p>Hi</p>')
    await user.click(screen.getByRole('button', { name: 'Save policies' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    const body = calls.find((c) => c.method === 'PATCH')?.body as {
      policies: Record<string, unknown>
    }
    expect(body.policies).toEqual({
      returns: '<p>Returns</p>',
      shipping: null,
      privacy: '<p>Hi</p>',
      terms: null,
    })
    expect(await screen.findByText('Policies saved.')).toBeInTheDocument()
  })
})

describe('Pages', () => {
  const list = { body: { data: [pageRow()], pageInfo: { nextCursor: null, hasMore: false } } }

  it('lists pages and deletes one after asking', async () => {
    const calls = mockStaffApi({
      ...settingsMe(),
      'GET /admin/api/pages': () => list,
      [`DELETE /admin/api/pages/${PAGE_ID}`]: () => ({ status: 204 }),
    })
    const user = userEvent.setup()
    renderAdmin(<PagesList />)
    const row = await screen.findByTestId('page-row')
    expect(within(row).getByText('Published')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete Our story' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete page' }),
    )
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
  })

  it('says a plan without custom pages has none, and calls nothing', async () => {
    const calls = mockStaffApi(
      { ...settingsMe(), 'GET /admin/api/pages': () => list },
      { 'custom_pages.max': 0 },
    )
    renderAdmin(<PagesList />)
    expect(await screen.findByText(/Custom pages are not part of your plan/)).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/admin/api/pages')).toBe(false)
  })

  it('creates a page: suggests the address from the title and shows a taken address', async () => {
    let n = 0
    const calls = mockStaffApi({
      ...settingsMe(),
      'POST /admin/api/pages': () =>
        n++ === 0
          ? { status: 409, body: { error: { code: 'PAGE_SLUG_TAKEN', message: 'taken' } } }
          : { status: 201, body: { data: pageRow() } },
    })
    const user = userEvent.setup()
    renderAdmin(<PageCreate />)
    await user.type(await screen.findByLabelText(/^Title \*/), 'Our Story')
    expect(screen.getByLabelText(/^Address/)).toHaveValue('our-story')
    await user.click(screen.getByRole('button', { name: 'Create page' }))
    expect(await screen.findByText('Another page already uses this address.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create page' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/settings/pages'))
    expect(calls.filter((c) => c.method === 'POST')[1]?.body).toMatchObject({
      slug: 'our-story',
      title: 'Our Story',
      status: 'draft',
    })
  })

  it('blocks an empty title before calling the API, focusing it', async () => {
    const calls = mockStaffApi(settingsMe())
    const user = userEvent.setup()
    renderAdmin(<PageCreate />)
    await user.click(await screen.findByRole('button', { name: 'Create page' }))
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/^Title \*/)).toHaveFocus())
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })
})

describe('ShippingView', () => {
  const zones = () => ({
    'GET /admin/api/shipping-zones': () => ({
      body: { data: [zoneRow()], pageInfo: { nextCursor: null, hasMore: false } },
    }),
  })

  it('shows zones with their regions and rates in words', async () => {
    mockStaffApi({ ...settingsMe(), ...zones() })
    renderAdmin(<ShippingView />)
    const zone = await screen.findByTestId('zone')
    expect(within(zone).getByText('Inside Dhaka')).toBeInTheDocument()
    expect(within(zone).getByText('Dhaka')).toBeInTheDocument()
    expect(within(zone).getByText(/^Flat ৳/)).toBeInTheDocument()
  })

  it('adds a weight rate with the price sent as paisa', async () => {
    const calls = mockStaffApi({
      ...settingsMe(),
      ...zones(),
      [`POST /admin/api/shipping-zones/${ZONE_ID}/rates`]: () => ({
        status: 201,
        body: { data: rateRow({ name: 'Heavy' }) },
      }),
    })
    const user = userEvent.setup()
    renderAdmin(<ShippingView />)
    await user.click(await screen.findByRole('button', { name: 'Add a rate to Inside Dhaka' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/^Name/), 'Heavy')
    await user.selectOptions(within(dialog).getByLabelText('Kind of rate'), 'weight')
    await user.type(within(dialog).getByLabelText(/^Price/), '150.5')
    await user.type(within(dialog).getByLabelText('Largest weight (grams)'), '2000')
    await user.click(within(dialog).getByRole('button', { name: 'Add rate' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'Heavy',
      type: 'weight',
      amount: 15050,
      minWeightG: 0,
      maxWeightG: 2000,
      freeOverSubtotal: null,
      estimatedDaysMin: null,
      estimatedDaysMax: null,
      codAllowed: true,
    })
  })

  it('creates a zone with chosen districts, and deletes a zone and a rate after asking', async () => {
    const calls = mockStaffApi({
      ...settingsMe(),
      ...zones(),
      'POST /admin/api/shipping-zones': () => ({ status: 201, body: { data: zoneRow() } }),
      [`DELETE /admin/api/shipping-zones/${ZONE_ID}`]: () => ({ status: 204 }),
      [`DELETE /admin/api/shipping-rates/${RATE_ID}`]: () => ({ status: 204 }),
    })
    const user = userEvent.setup()
    renderAdmin(<ShippingView />)
    await user.click(await screen.findByRole('button', { name: 'New zone' }))
    let dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/^Name/), 'Hills')
    await user.click(within(dialog).getByLabelText('Bandarban'))
    await user.click(within(dialog).getByRole('button', { name: 'Create zone' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'Hills',
      countries: ['BD'],
      regions: ['district:bandarban'],
      sort: 0,
    })

    await user.click(await screen.findByRole('button', { name: 'Delete rate Standard' }))
    dialog = await screen.findByRole('dialog')
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: 'Delete rate' }))
    await waitFor(() => expect(calls.some((c) => c.path.includes('/shipping-rates/'))).toBe(true))
    await user.click(await screen.findByRole('button', { name: 'Delete zone Inside Dhaka' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete zone' }),
    )
    await waitFor(() => expect(calls.some((c) => c.path.includes('/shipping-zones/'))).toBe(true))
  })

  it('shows no buttons to a role that cannot write shipping', async () => {
    mockStaffApi({ ...settingsMe(['shipping:read']), ...zones() })
    renderAdmin(<ShippingView />)
    await screen.findByTestId('zone')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'New zone' })).toBeNull())
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull()
  })
})

describe('PaymentsView', () => {
  const gateway = {
    provider: 'sslcommerz',
    env: 'live',
    sandbox: true,
    status: 'active',
    credentials: { storeId: 'te****23', storePassword: '****' },
    createdAt: 'x',
    updatedAt: 'x',
  }
  const base = () => ({
    ...settingsMe(),
    'GET /admin/api/store': () => ({ body: { data: storeSettings() } }),
  })

  it('says the test gateway is always used in test mode and offers no credentials form', async () => {
    mockStaffApi({ ...base(), 'GET /admin/api/payments/gateways': () => ({ body: { data: [] } }) })
    renderAdmin(<PaymentsView />, 'test')
    expect(await screen.findByText(/always uses its own test gateway/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Store password/)).toBeNull()
  })

  it('in live mode shows masked values and saves new credentials without keeping the password', async () => {
    const calls = mockStaffApi({
      ...base(),
      'GET /admin/api/payments/gateways': () => ({ body: { data: [gateway] } }),
      'PUT /admin/api/payments/gateways/sslcommerz': () => ({ body: { data: gateway } }),
    })
    const user = userEvent.setup()
    renderAdmin(<PaymentsView />, 'live')
    expect(await screen.findByText('te****23')).toBeInTheDocument()
    const pw = screen.getByLabelText(/Store password/)
    expect(pw).toHaveAttribute('type', 'password')
    expect(pw).toHaveValue('')
    await user.type(screen.getByLabelText(/Store ID/), 'fake-id')
    await user.type(pw, 'fake-pass')
    await user.click(screen.getByRole('button', { name: 'Save SSLCommerz' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      credentials: { storeId: 'fake-id', storePassword: 'fake-pass' },
      sandbox: true,
      status: 'active',
    })
    await waitFor(() => expect(screen.getByLabelText(/Store password/)).toHaveValue(''))
  })

  it('removes SSLCommerz only after confirming', async () => {
    const calls = mockStaffApi({
      ...base(),
      'GET /admin/api/payments/gateways': () => ({ body: { data: [gateway] } }),
      'DELETE /admin/api/payments/gateways/sslcommerz': () => ({ status: 204 }),
    })
    const user = userEvent.setup()
    renderAdmin(<PaymentsView />, 'live')
    await user.click(await screen.findByRole('button', { name: 'Remove SSLCommerz' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove SSLCommerz' }),
    )
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
  })
})
