import { existsSync, mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/**
 * The settings area against the REAL local API and its worker, on the rehearsal store, in the
 * TEST environment. Like e2e/admin.spec.ts it signs in with E2E_STAFF_EMAIL and
 * E2E_STAFF_PASSWORD (skipped without them) and shares the saved session in
 * `e2e/.auth/staff.json`. Every test puts back what it changed, and `afterAll` deletes what a
 * run that stopped halfway left behind (zones, pages, roles, members and recipients carry the run id).
 */
const EMAIL = process.env.E2E_STAFF_EMAIL
const PASSWORD = process.env.E2E_STAFF_PASSWORD
const AUTH = 'e2e/.auth/staff.json'
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'

const run = Date.now().toString(36)
const ZONE = `E2E zone ${run}`
const PAGE_TITLE = `E2E page ${run}`
const PAGE_SLUG = `e2e-page-${run}`
const ROLE = `E2E role ${run}`
const ROLE_KEY = `e2e-role-${run}`
const MEMBER = `e2e-member-${run}@example.com`
const RECIPIENT = `e2e-recipient-${run}@example.com`

type Row = { id: string; [k: string]: unknown }

test.describe('settings', () => {
  test.skip(
    !EMAIL || !PASSWORD,
    'Staff e2e skipped: set E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD in .env.local (see the README, "Staff e2e").',
  )
  test.describe.configure({ mode: 'serial' })

  let context: BrowserContext
  let page: Page
  let origin: string
  const problems: string[] = []

  test.beforeAll(async ({ browser, baseURL }) => {
    origin = baseURL as string
    context = await browser.newContext({
      baseURL,
      ...(existsSync(AUTH) ? { storageState: AUTH } : {}),
    })
    page = await context.newPage()
    page.on('pageerror', (e) => problems.push(String(e)))
    page.on('console', (m) => {
      if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text())
    })
  })

  const api = {
    list: async (path: string) =>
      ((await (await page.request.get(`/admin/api/${path}`)).json()) as { data: Row[] }).data,
    del: (path: string) =>
      page.request.delete(`/admin/api/${path}`, { headers: { origin } }).catch(() => undefined),
  }

  test.afterAll(async () => {
    try {
      for (const z of await api.list('shipping-zones'))
        if (String(z.name).includes(run)) await api.del(`shipping-zones/${z.id}`)
      for (const p of await api.list('pages'))
        if (String(p.slug).includes(run)) await api.del(`pages/${p.id}`)
      for (const m of await api.list('staff'))
        if (String(m.email).includes(run)) await api.del(`staff/${m.id}`)
      for (const r of await api.list('roles'))
        if (String(r.key).includes(run)) await api.del(`roles/${r.id}`)
      for (const r of await api.list('notifications/test-recipients'))
        if (String(r.address).includes(run)) await api.del(`notifications/test-recipients/${r.id}`)
    } catch {
      /* the cleanup is a safety net */
    }
    try {
      mkdirSync('e2e/.auth', { recursive: true })
      await context.storageState({ path: AUTH })
    } catch {
      /* keeping the session is a convenience */
    }
    await context.close()
  })

  async function open(path: string) {
    await page.goto(path)
    if (new URL(page.url()).pathname.startsWith('/admin/login')) {
      await page.getByLabel('Email').fill(EMAIL as string)
      await page.getByLabel('Password').fill(PASSWORD as string)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await page.waitForURL((u) => !u.pathname.startsWith('/admin/login'))
      await page.goto(path)
    }
  }

  test('the settings area has its own navigation and no sideways scroll at 360 px', async () => {
    await open('/admin/settings/store')
    await expect(page.getByRole('heading', { name: 'Settings: Store', level: 1 })).toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Settings' })
    await expect(nav.getByRole('link', { name: 'Shipping' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Roles' })).toBeVisible()
    await page.setViewportSize({ width: 360, height: 800 })
    for (const section of [
      'store',
      'branding',
      'policies',
      'pages',
      'shipping',
      'payments',
      'notifications',
      'test-recipients',
      'staff',
      'roles',
    ]) {
      await page.goto(`/admin/settings/${section}`)
      await expect(page.getByLabel('Settings section')).toBeVisible()
      await page.waitForLoadState('networkidle')
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(wide, `${section} scrolls sideways at 360 px`).toBeLessThanOrEqual(0)
    }
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  test('the announcement shows on the storefront at once (revalidated), and is restored', async () => {
    await open('/admin/settings/store')
    const box = page.getByLabel(/^Announcement text/)
    await expect(box).not.toHaveValue('')
    const original = await box.inputValue()
    const text = `E2E announcement ${run}`
    try {
      await box.fill(text)
      await page.getByRole('button', { name: 'Save store settings' }).click()
      await expect(page.getByText('Store settings saved.')).toBeVisible()
      const shop = await context.newPage()
      await shop.goto('/en')
      await expect(shop.getByText(text)).toBeVisible()
      await shop.close()
    } finally {
      await page.goto('/admin/settings/store')
      await page.getByLabel(/^Announcement text/).fill(original)
      await page.getByRole('button', { name: 'Save store settings' }).click()
      await expect(page.getByText('Store settings saved.')).toBeVisible()
    }
    const shop = await context.newPage()
    await shop.goto('/en')
    await expect(shop.getByText(original).first()).toBeVisible()
    await expect(shop.getByText(text)).toHaveCount(0)
    await shop.close()
  })

  test('create a shipping zone with a rate, edit the rate, delete the zone', async () => {
    await open('/admin/settings/shipping')
    await page.getByRole('button', { name: 'New zone' }).click()
    let dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Name/).fill(ZONE)
    await dialog.locator('summary', { hasText: 'Chattogram' }).click()
    await dialog.getByLabel('Bandarban').check()
    await dialog.getByRole('button', { name: 'Create zone' }).click()
    await expect(page.getByText(`Zone "${ZONE}" created.`)).toBeVisible()
    const zone = page.getByTestId('zone').filter({ hasText: ZONE })
    await expect(zone.getByText('Bandarban', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: `Add a rate to ${ZONE}` }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Name/).fill('E2E rate')
    await dialog.getByLabel(/^Price/).fill('99')
    await dialog.getByLabel('Free over (৳)').fill('2000')
    await dialog.getByRole('button', { name: 'Add rate' }).click()
    await expect(page.getByText('Rate "E2E rate" added.')).toBeVisible()
    await expect(zone.getByText(/Flat ৳99/)).toBeVisible()

    await page.getByRole('button', { name: 'Edit rate E2E rate' }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Price/).fill('120.50')
    await dialog.getByRole('button', { name: 'Save rate' }).click()
    await expect(page.getByText('Rate "E2E rate" saved.')).toBeVisible()
    await expect(zone.getByText(/Flat ৳120\.50/)).toBeVisible()

    await page.getByRole('button', { name: `Delete zone ${ZONE}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete zone' }).click()
    await expect(page.getByText(`Zone "${ZONE}" deleted.`)).toBeVisible()
    await expect(page.getByTestId('zone').filter({ hasText: ZONE })).toHaveCount(0)
  })

  test('create a custom page, open it on the storefront, delete it', async () => {
    await open('/admin/settings/pages/new')
    await page.getByLabel(/^Title \*/).fill(PAGE_TITLE)
    await expect(page.getByLabel(/^Address/)).toHaveValue(PAGE_SLUG)
    await page.getByLabel('Status').selectOption('published')
    await page
      .getByLabel('Page text (HTML)')
      .fill(`<h2>Hello</h2><p>Written by the e2e run ${run}.</p>`)
    await page.getByRole('button', { name: 'Create page' }).click()
    await expect(page.getByText(`Page "${PAGE_TITLE}" created.`)).toBeVisible()
    await page.waitForURL(/\/admin\/settings\/pages$/)

    const shop = await context.newPage()
    const res = await shop.goto(`/en/pages/${PAGE_SLUG}`)
    expect(res?.status()).toBe(200)
    await expect(shop.getByText(`Written by the e2e run ${run}.`)).toBeVisible()

    await page.getByRole('button', { name: `Delete ${PAGE_TITLE}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete page' }).click()
    await expect(page.getByText(`Page "${PAGE_TITLE}" deleted.`)).toBeVisible()
    // Gone from the shop at once too: the delete refreshed the cached page.
    const gone = await shop.goto(`/en/pages/${PAGE_SLUG}`)
    expect(gone?.status()).toBe(404)
    await shop.close()
  })

  test('add a throwaway test recipient, verify it with the code from Mailpit, remove it', async () => {
    await open('/admin/settings/test-recipients')
    await expect(page.getByText(/in test mode, customers only get messages/i)).toBeVisible()
    await page.getByLabel(/^Email address/).fill(RECIPIENT)
    await page.getByRole('button', { name: 'Add and send code' }).click()
    await expect(page.getByText(`A code was sent to ${RECIPIENT}.`)).toBeVisible()
    let code: string | null = null
    for (let i = 0; i < 30 && !code; i++) {
      const found = (await (
        await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${RECIPIENT}`)}&limit=1`,
        )
      ).json()) as { messages?: { ID: string }[] }
      const id = found.messages?.[0]?.ID
      if (id) {
        const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as {
          Text: string
        }
        code = /\b(\d{6})\b/.exec(msg.Text)?.[1] ?? null
      }
      if (!code) await new Promise((r) => setTimeout(r, 1000))
    }
    expect(code, `no code reached ${RECIPIENT} in Mailpit`).not.toBeNull()
    const row = page.getByTestId('recipient').filter({ hasText: RECIPIENT })
    await row.getByLabel(/^Code sent to/).fill('000000')
    await row.getByRole('button', { name: 'Verify' }).click()
    await expect(row.getByText(/That code is not right/)).toBeVisible()
    await row.getByLabel(/^Code sent to/).fill(code as string)
    await row.getByRole('button', { name: 'Verify' }).click()
    await expect(row.getByText(/^Verified/)).toBeVisible()
    await page.getByRole('button', { name: `Remove ${RECIPIENT}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove recipient' }).click()
    await expect(page.getByText('Test recipient removed.')).toBeVisible()
    await expect(page.getByTestId('recipient').filter({ hasText: RECIPIENT })).toHaveCount(0)
  })

  test('create a custom role, invite someone with it, change the role, remove them, delete the role', async () => {
    await open('/admin/settings/roles')
    await page.getByRole('button', { name: 'New role' }).click()
    let dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Name/).fill(ROLE)
    await expect(dialog.getByLabel(/^Key/)).toHaveValue(ROLE_KEY)
    await dialog
      .getByRole('listitem')
      .filter({ hasText: /^Orders/ })
      .getByLabel('View')
      .check()
    await dialog.getByRole('button', { name: 'Create role' }).click()
    await expect(page.getByText(`Role "${ROLE}" created.`)).toBeVisible()
    await expect(
      page
        .getByTestId('role')
        .filter({ hasText: ROLE })
        .getByText(/orders:read/),
    ).toBeVisible()

    await open('/admin/settings/staff')
    await page.getByRole('button', { name: 'Invite someone' }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Email/).fill(MEMBER)
    await dialog.getByLabel(/^Role/).selectOption({ label: ROLE })
    await dialog.getByRole('button', { name: 'Send invitation' }).click()
    await expect(page.getByText(`An invitation was sent to ${MEMBER}.`)).toBeVisible()
    const row = page.getByTestId('member').filter({ hasText: MEMBER })
    await expect(row.getByText('Invited')).toBeVisible()
    await expect(row.getByText(new RegExp(ROLE))).toBeVisible()

    await page.getByRole('button', { name: `Change the role of ${MEMBER}` }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByLabel('Role', { exact: true }).selectOption({ label: 'Staff' })
    await dialog.getByRole('button', { name: 'Save role' }).click()
    await expect(page.getByText(`${MEMBER} is now Staff.`)).toBeVisible()

    // Nothing to remove or change for the owner (yourself).
    const own = page.getByTestId('member').filter({ hasText: '(you)' })
    await expect(own.getByRole('button')).toHaveCount(0)

    await page.getByRole('button', { name: `Remove ${MEMBER}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove member' }).click()
    await expect(page.getByText(`${MEMBER} was removed.`)).toBeVisible()

    await open('/admin/settings/roles')
    await page.getByRole('button', { name: `Delete role ${ROLE}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete role' }).click()
    await expect(page.getByText(`Role "${ROLE}" deleted.`)).toBeVisible()
  })

  test('toggle one notification setting and restore it', async () => {
    await open('/admin/settings/notifications')
    const box = page.getByTestId('toggle-customer:order.delivered:email')
    await expect(box).toBeChecked()
    await box.click()
    await expect(page.getByText(/switched off\./)).toBeVisible()
    await expect(box).not.toBeChecked()
    await box.click()
    await expect(page.getByText(/switched on\./)).toBeVisible()
    await expect(box).toBeChecked()
  })

  test('the other sections load without errors', async () => {
    for (const section of ['branding', 'policies', 'payments']) {
      await page.goto(`/admin/settings/${section}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
    }
    await page.goto('/admin/settings/payments')
    await expect(page.getByText(/always uses its own test gateway/)).toBeVisible()
    expect(problems).toEqual([])
  })
})
