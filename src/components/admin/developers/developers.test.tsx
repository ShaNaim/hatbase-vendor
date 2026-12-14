// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, mockStaffApi, renderAdmin } from '@/test/admin-utils'
import { router } from '@/test/nav-mock'
import { settingsMe } from '@/test/settings-fixtures'
import { ApiKeysView } from './api-keys-view'
import { AuditView } from './audit-view'
import { DevelopersFrame } from './developers-frame'
import { MessagesView } from './messages-view'
import { SecretDialog } from './secret-dialog'
import { WebhooksView } from './webhooks-view'

vi.mock('next/navigation', async () => (await import('@/test/nav-mock')).navigationMock())
vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))
vi.mock('@/lib/env/public', () => ({
  publicEnv: {
    apiUrl: 'http://localhost:4000',
    siteUrl: 'https://shop.example.com',
    publishableKey: 'pk_test_siteKEY1234',
  },
}))

afterEach(() => vi.unstubAllGlobals())

const ALL = [
  'api_keys:read',
  'api_keys:write',
  'webhooks:read',
  'webhooks:write',
  'notifications:read',
  'audit:read',
]
const page = <T,>(data: T[]) => ({ data, pageInfo: { nextCursor: null, hasMore: false } })

const siteKey = {
  id: '11111111-1111-4111-8111-111111111111',
  type: 'publishable',
  env: 'test',
  name: 'Storefront',
  prefix: 'pk_test_si',
  scopes: null,
  allowedOrigins: ['https://shop.example.com'],
  status: 'active',
  expiresAt: null,
  lastUsedAt: '2026-12-10T08:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  key: 'pk_test_siteKEY1234',
}
const testSecret = {
  ...siteKey,
  id: '22222222-2222-4222-8222-222222222222',
  type: 'secret',
  name: 'Server',
  prefix: 'sk_test_cd',
  scopes: ['products:read'],
  allowedOrigins: [],
  lastUsedAt: null,
  key: undefined,
}
const liveSecret = {
  ...testSecret,
  id: '33333333-3333-4333-8333-333333333333',
  env: 'live',
  name: 'Live server',
  prefix: 'sk_live_ef',
}

const keyRoutes = (permissions = ALL) => ({
  ...settingsMe(permissions),
  'GET /admin/api/api-keys': () => ({ body: page([siteKey, testSecret, liveSecret]) }),
})
const writes = (calls: { method: string }[]) => calls.filter((c) => c.method !== 'GET')

describe('ApiKeysView', () => {
  it('lists name, kind, mode, status, scopes or origins and last use, and marks the site key', async () => {
    mockStaffApi(keyRoutes())
    renderAdmin(<ApiKeysView />)
    const rows = await screen.findAllByTestId('api-key')
    expect(rows).toHaveLength(3)
    const site = rows[0]!
    expect(within(site).getByText('Storefront')).toBeInTheDocument()
    expect(within(site).getByText('This site runs on this key')).toBeInTheDocument()
    expect(within(site).getByText('https://shop.example.com')).toBeInTheDocument()
    expect(within(site).getByText('pk_test_siteKEY1234')).toBeInTheDocument()
    expect(within(rows[1]!).queryByText('This site runs on this key')).toBeNull()
    expect(within(rows[1]!).getByText('products:read')).toBeInTheDocument()
    expect(within(rows[1]!).getByText(/^sk_test_cd•+/)).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Never')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Reveal/ })).toHaveLength(1)
  })

  it('puts the keys in use first, this site’s at the top, and folds revoked ones away', async () => {
    const oldE2e = {
      ...siteKey,
      id: '44444444-4444-4444-8444-444444444444',
      name: 'e2e-old',
      status: 'revoked',
      key: 'pk_test_oldKEY',
    }
    mockStaffApi({
      ...settingsMe(ALL),
      'GET /admin/api/api-keys': () => ({ body: page([oldE2e, testSecret, siteKey]) }),
    })
    renderAdmin(<ApiKeysView />)
    const rows = await screen.findAllByTestId('api-key')
    expect(within(rows[0]!).getByText('Storefront')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Server')).toBeInTheDocument()
    const folded = screen.getByText('Revoked keys (1)').closest('details')!
    expect(folded).not.toHaveAttribute('open')
    expect(within(folded).getByText('e2e-old')).toBeInTheDocument()
  })

  it('says "this site runs on this key" before rotating or revoking it', async () => {
    const calls = mockStaffApi(keyRoutes())
    renderAdmin(<ApiKeysView />)
    await userEvent.click(await screen.findByRole('button', { name: 'Rotate Storefront' }))
    expect(
      await screen.findByText(/This site runs on this key\. After you rotate it/),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke Storefront' }))
    expect(
      await screen.findByText(/This site runs on this key\. Once it is revoked/),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(writes(calls)).toEqual([])
  })

  it('does not warn about another key', async () => {
    mockStaffApi(keyRoutes())
    renderAdmin(<ApiKeysView />)
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke Server' }))
    expect(
      await screen.findByText(/Anything that uses it is refused|anything that uses it is refused/),
    ).toBeInTheDocument()
    expect(screen.queryByText(/This site runs on this key\. Once/)).toBeNull()
  })

  it('reveals a test secret into state only, then hides it', async () => {
    const fetchCalls: string[] = []
    mockStaffApi({
      ...keyRoutes(),
      [`POST /admin/api/api-keys/${testSecret.id}/reveal`]: (c) => {
        fetchCalls.push(c.path)
        return { body: { data: { id: testSecret.id, key: 'sk_test_SECRET123' } } }
      },
    })
    renderAdmin(<ApiKeysView />)
    await userEvent.click(await screen.findByRole('button', { name: /Reveal/ }))
    expect(await screen.findByText('sk_test_SECRET123')).toBeInTheDocument()
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain('SECRET123')
    await userEvent.click(screen.getByRole('button', { name: /Hide/ }))
    expect(screen.queryByText('sk_test_SECRET123')).toBeNull()
    expect(fetchCalls).toHaveLength(1)
  })

  it('creates a publishable key and shows its secret once, then drops it', async () => {
    const calls = mockStaffApi({
      ...keyRoutes(),
      'POST /admin/api/api-keys': () => ({
        status: 201,
        body: {
          data: {
            ...siteKey,
            id: 'new',
            name: 'e2e-1',
            key: 'pk_test_NEWKEY999',
            plainKey: 'pk_test_NEWKEY999',
          },
        },
      }),
    })
    renderAdmin(<ApiKeysView />)
    await userEvent.click(await screen.findByRole('button', { name: /New key/ }))
    const form = await screen.findByRole('form', { name: 'New API key' })
    await userEvent.type(within(form).getByLabelText(/Name/), 'e2e-1')
    await userEvent.type(within(form).getByLabelText('Allowed origins'), 'https://a.example.com')
    await userEvent.click(within(form).getByRole('button', { name: 'Create key' }))
    expect(await screen.findByTestId('one-time-secret')).toHaveTextContent('pk_test_NEWKEY999')
    expect(writes(calls)[0]).toMatchObject({
      method: 'POST',
      body: {
        type: 'publishable',
        env: 'test',
        name: 'e2e-1',
        allowedOrigins: ['https://a.example.com'],
      },
    })
    await userEvent.click(screen.getByRole('button', { name: 'I have saved it' }))
    await waitFor(() => expect(screen.queryByTestId('one-time-secret')).toBeNull())
    expect(document.body.textContent).not.toContain('NEWKEY999')
  })

  it('shows a focused, linked error for a bad origin and sends nothing', async () => {
    const calls = mockStaffApi(keyRoutes())
    renderAdmin(<ApiKeysView />)
    await userEvent.click(await screen.findByRole('button', { name: /New key/ }))
    const form = await screen.findByRole('form', { name: 'New API key' })
    await userEvent.type(within(form).getByLabelText(/Name/), 'k')
    await userEvent.type(
      within(form).getByLabelText('Allowed origins'),
      'https://a.example.com/path',
    )
    await userEvent.click(within(form).getByRole('button', { name: 'Create key' }))
    const box = await within(form).findByLabelText('Allowed origins')
    await waitFor(() => expect(box).toHaveFocus())
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(box).toHaveAccessibleDescription(/is not an origin/)
    expect(writes(calls)).toEqual([])
  })

  it.each([
    ['SCOPE_ESCALATION', 403, /only give a role or a key permissions you have yourself/],
    ['PLAN_LIMIT_REACHED', 402, /limit for API keys .* is reached/],
  ])('explains %s in plain words', async (code, status, words) => {
    mockStaffApi({
      ...keyRoutes(),
      'POST /admin/api/api-keys': () => ({
        status,
        body: {
          error: { code, message: 'x', details: { key: 'api_keys.max', limit: 2, usage: 2 } },
        },
      }),
    })
    renderAdmin(<ApiKeysView />)
    await userEvent.click(await screen.findByRole('button', { name: /New key/ }))
    const form = await screen.findByRole('form', { name: 'New API key' })
    await userEvent.type(within(form).getByLabelText(/Name/), 'k')
    await userEvent.click(within(form).getByRole('button', { name: 'Create key' }))
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(words)
  })

  it('offers no changes without api_keys:write', async () => {
    mockStaffApi(keyRoutes(['api_keys:read']))
    renderAdmin(<ApiKeysView />)
    await screen.findAllByTestId('api-key')
    expect(screen.queryByRole('button', { name: /New key/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Rotate|Revoke|Edit/ })).toBeNull()
  })
})

describe('SecretDialog', () => {
  it('shows nothing when there is no secret, and cannot be dismissed by Escape', async () => {
    const done = vi.fn()
    const { rerender } = renderAdmin(
      <SecretDialog secret={null} title="T" label="Key" onDone={done} />,
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(<SecretDialog secret="whsec_abc" title="T" label="Signing secret" onDone={done} />)
    expect(await screen.findByTestId('one-time-secret')).toHaveTextContent('whsec_abc')
    await userEvent.keyboard('{Escape}')
    expect(done).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'I have saved it' }))
    expect(done).toHaveBeenCalledTimes(1)
  })
})

const hook = {
  id: '44444444-4444-4444-8444-444444444444',
  url: 'https://example.com/haatbase-e2e',
  description: 'e2e',
  events: ['product.updated', 'stock.low'],
  status: 'enabled',
  consecutiveFailures: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}
const events = page([
  { type: 'product.updated', description: 'A product changed.' },
  { type: 'stock.low', description: 'A variant ran low.' },
  { type: 'ping', description: 'Test ping.' },
])

describe('WebhooksView', () => {
  const routes = (extra = {}) => ({
    ...settingsMe(ALL),
    'GET /admin/api/webhooks': () => ({ body: page([hook]) }),
    'GET /admin/api/webhook-events': () => ({ body: events }),
    ...extra,
  })

  it('lists endpoints, explains why local delivery fails and shows this site’s receiver', async () => {
    mockStaffApi(routes())
    renderAdmin(<WebhooksView />)
    expect(await screen.findByRole('link', { name: hook.url })).toHaveAttribute(
      'href',
      `/admin/developers/webhooks/${hook.id}`,
    )
    expect(screen.getByText(/refuses local and private addresses/)).toBeInTheDocument()
    expect(screen.getByText('https://shop.example.com/api/webhooks/haatbase')).toBeInTheDocument()
    expect(screen.getByText('product.updated, stock.low', { exact: false })).toBeInTheDocument()
  })

  it('creates an endpoint with events and their descriptions, and shows the secret once', async () => {
    const calls = mockStaffApi(
      routes({
        'POST /admin/api/webhooks': () => ({
          status: 201,
          body: { data: { ...hook, id: 'new', secret: 'whsec_ONCEONLY0001' } },
        }),
      }),
    )
    renderAdmin(<WebhooksView />)
    await userEvent.click(await screen.findByRole('button', { name: /New endpoint/ }))
    const form = await screen.findByRole('form', { name: 'New endpoint' })
    expect(await within(form).findByText('A product changed.')).toBeInTheDocument()
    expect(within(form).queryByText('ping')).toBeNull()
    await userEvent.type(within(form).getByLabelText(/Address/), hook.url)
    await userEvent.click(within(form).getByLabelText(/product\.updated/))
    await userEvent.click(within(form).getByLabelText(/stock\.low/))
    await userEvent.click(within(form).getByRole('button', { name: 'Create endpoint' }))
    const dialog = await screen.findByRole('dialog', { name: /was created/ })
    expect(within(dialog).getByTestId('one-time-secret')).toHaveTextContent('whsec_ONCEONLY0001')
    expect(within(dialog).getByText(/HAATBASE_WEBHOOK_SECRET/)).toBeInTheDocument()
    expect(writes(calls)[0]).toMatchObject({
      body: { url: hook.url, events: ['product.updated', 'stock.low'] },
    })
    await userEvent.click(screen.getByRole('button', { name: 'I have saved it' }))
    await waitFor(() => expect(document.body.textContent).not.toContain('ONCEONLY0001'))
  })

  it('explains a refused address plainly', async () => {
    mockStaffApi(
      routes({
        'POST /admin/api/webhooks': () => ({
          status: 422,
          body: { error: { code: 'WEBHOOK_URL_FORBIDDEN', message: 'forbidden' } },
        }),
      }),
    )
    renderAdmin(<WebhooksView />)
    await userEvent.click(await screen.findByRole('button', { name: /New endpoint/ }))
    const form = await screen.findByRole('form', { name: 'New endpoint' })
    await userEvent.type(within(form).getByLabelText(/Address/), 'https://localhost/x')
    expect(
      await within(form).findByText(/looks like a local or private address/),
    ).toBeInTheDocument()
    await userEvent.click(await within(form).findByLabelText(/product\.updated/))
    await userEvent.click(within(form).getByRole('button', { name: 'Create endpoint' }))
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(
      /cannot deliver to that address/,
    )
    expect(screen.getByTestId('toast-error')).toHaveTextContent(/webhook:send/)
  })

  it('sends a test ping, and rotates and deletes only after a confirmation', async () => {
    const calls = mockStaffApi(
      routes({
        [`POST /admin/api/webhooks/${hook.id}/test`]: () => ({ status: 202, body: { data: {} } }),
        [`POST /admin/api/webhooks/${hook.id}/rotate-secret`]: () => ({
          status: 201,
          body: { data: { ...hook, secret: 'whsec_ROTATED00001' } },
        }),
        [`DELETE /admin/api/webhooks/${hook.id}`]: () => ({ status: 204 }),
      }),
    )
    renderAdmin(<WebhooksView />)
    await userEvent.click(await screen.findByRole('button', { name: 'Send test ping' }))
    await waitFor(() => expect(writes(calls)).toHaveLength(1))
    await userEvent.click(screen.getByRole('button', { name: 'Rotate secret' }))
    expect(writes(calls)).toHaveLength(1)
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Rotate the secret' }),
    )
    expect(await screen.findByTestId('one-time-secret')).toHaveTextContent('whsec_ROTATED00001')
    await userEvent.click(screen.getByRole('button', { name: 'I have saved it' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(writes(calls)).toHaveLength(2)
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Delete the endpoint',
      }),
    )
    await waitFor(() => expect(writes(calls)).toHaveLength(3))
    expect(writes(calls)[2]).toMatchObject({ method: 'DELETE' })
  })
})

const message = (extra = {}) => ({
  id: '55555555-5555-4555-8555-555555555555',
  channel: 'email',
  direction: 'outbound',
  audience: 'customer',
  eventKey: 'order.confirmed',
  template: 'order.confirmed',
  to: 'a@example.com',
  from: null,
  subject: 'Your order',
  status: 'suppressed',
  suppressionReason: 'test_mode',
  providerMessageId: null,
  error: null,
  customerId: null,
  orderId: null,
  counted: false,
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  ...extra,
})

describe('MessagesView and AuditView', () => {
  it('explains why a message was not sent and opens a detail view', async () => {
    mockStaffApi({
      ...settingsMe(ALL),
      'GET /admin/api/messages': () => ({
        body: page([
          message(),
          message({ id: 'x2', suppressionReason: 'quota', to: 'b@example.com' }),
        ]),
      }),
      '(unused)': () => ({}),
      'GET /admin/api/messages/55555555-5555-4555-8555-555555555555': () => ({
        body: { data: message() },
      }),
    })
    renderAdmin(<MessagesView />)
    const reasons = await screen.findAllByTestId('reason')
    expect(reasons[0]).toHaveTextContent(/Test mode/)
    expect(reasons[1]).toHaveTextContent(/quota/)
    await userEvent.click(
      screen.getAllByRole('button', {
        name: /Open the order.confirmed message to a@example.com/,
      })[0]!,
    )
    const dialog = await screen.findByRole('dialog', { name: 'Message' })
    expect(await within(dialog).findByText('Your order')).toBeInTheDocument()
  })

  it('keeps a filter in the address and sends it to the API', async () => {
    const urls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        urls.push(String(input))
        if (String(input).includes('auth/me'))
          return jsonResponse({
            data: { ...(await import('@/test/admin-utils')).me, permissions: ALL },
          })
        return jsonResponse(page([]))
      }),
    )
    renderAdmin(<MessagesView />)
    await userEvent.selectOptions(await screen.findByLabelText('Channel'), 'email')
    expect(router.replace).toHaveBeenCalledWith('/admin/products?channel=email', { scroll: false })
  })

  it('lists audit entries with their actor and target', async () => {
    mockStaffApi({
      ...settingsMe(ALL),
      'GET /admin/api/audit-logs': () => ({
        body: page([
          {
            id: 'a1',
            storeId: null,
            env: 'test',
            actorType: 'staff',
            actorId: null,
            impersonatorAdminId: null,
            action: 'product.updated',
            targetType: 'product',
            targetId: 'p1',
            changes: { price: { from: 1, to: 2 } },
            ip: '::1',
            userAgent: null,
            requestId: 'r1',
            createdAt: '2026-12-10T08:00:00.000Z',
          },
        ]),
      }),
    })
    renderAdmin(<AuditView />)
    const row = await screen.findByTestId('audit-entry')
    expect(row).toHaveTextContent('product.updated')
    expect(row).toHaveTextContent('Staff member · product p1')
    await userEvent.click(
      within(row).getByRole('button', { name: /Open the product.updated entry/ }),
    )
    expect(await screen.findByLabelText('What changed')).toHaveTextContent('"price"')
  })
})

describe('DevelopersFrame', () => {
  it('lists only the parts the role can read', async () => {
    mockStaffApi(settingsMe(['webhooks:read', 'audit:read']))
    renderAdmin(
      <DevelopersFrame current="webhooks">
        <p>Body</p>
      </DevelopersFrame>,
    )
    const nav = await screen.findByRole('navigation', { name: 'Developers' })
    await waitFor(() =>
      expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
        'Webhooks',
        'Audit log',
      ]),
    )
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe('Webhooks')
  })
})
