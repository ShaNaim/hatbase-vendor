import { existsSync, mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { signatureHeader } from '../src/lib/webhooks/signature'
import { E2E_WEBHOOK_SECRET } from './webhook-secret'

/**
 * Billing, developers, the setup checklist and the webhook receiver, against the REAL local API,
 * on the rehearsal store, in the TEST environment. Signs in like e2e/admin.spec.ts (skipped
 * without E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD) and shares the saved session.
 *
 * What it will NOT do: change, cancel or buy anything in billing (it only opens a confirmation and
 * closes it), send the live-mode request, touch the keys this site runs on (it creates, edits,
 * rotates and revokes its own publishable keys named `e2e-<run>`), or create a secret key.
 */
const EMAIL = process.env.E2E_STAFF_EMAIL
const PASSWORD = process.env.E2E_STAFF_PASSWORD
const AUTH = 'e2e/.auth/staff.json'

const run = Date.now().toString(36)
const KEY_NAME = `e2e-${run}`
const HOOK_URL = 'https://example.com/haatbase-e2e'
const PRODUCT = `E2E Lamp ${run}`
/** The staff call limit counts per minute. */
const RATE_WINDOW_MS = 60_000
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

type Row = { id: string; [k: string]: unknown }

test.describe('developers, billing and the webhook receiver', () => {
  test.skip(
    !EMAIL || !PASSWORD,
    'Staff e2e skipped: set E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD in .env.local (see the README, "Staff e2e").',
  )
  test.describe.configure({ mode: 'serial' })

  let context: BrowserContext
  let page: Page
  let origin: string
  let productId = ''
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

  test.afterAll(async () => {
    test.setTimeout(RATE_WINDOW_MS + 30_000)
    // A safety net for a run that stopped halfway: only what this run made, by its own name or id.
    const list = async (path: string) =>
      ((await (await page.request.get(`/admin/api/${path}`)).json()) as { data: Row[] }).data
    try {
      for (const k of await list('api-keys?limit=100'))
        if (String(k.name).startsWith(KEY_NAME) && k.status !== 'revoked')
          await page.request.post(`/admin/api/api-keys/${k.id}/revoke`, { headers: { origin } })
      for (const w of await list('webhooks?limit=100'))
        if (w.url === HOOK_URL)
          await page.request.delete(`/admin/api/webhooks/${w.id}`, { headers: { origin } })
      if (productId)
        await page.request.delete(`/admin/api/products/${productId}`, { headers: { origin } })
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
    // The plan caps one staff member's API calls per minute, and every spec shares that member.
    // This spec reads a lot of pages, so give the minute time to run out before the next spec
    // (orders, settings) starts; otherwise their first calls can be answered `429`.
    await new Promise((resolve) => setTimeout(resolve, RATE_WINDOW_MS))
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

  test('billing shows the plan, the usage meters and the invoices, and writes nothing', async () => {
    await open('/admin/billing')
    await expect(page.getByRole('heading', { name: 'Billing', level: 1 })).toBeVisible()
    await expect(page.getByTestId('plan-name')).toBeVisible()
    await expect(page.getByTestId('usage-meter').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Invoices' })).toBeVisible()
    await expect(page.getByTestId('plan').first()).toBeVisible()
    // Read only: open one confirmation, read it, close it.
    const ask = page
      .getByRole('button', { name: /^(Cancel at the end of the period|Keep my subscription)$/ })
      .first()
    if (await ask.count()) {
      await ask.click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('list')).toBeVisible()
      await dialog.getByRole('button', { name: 'Not now' }).click()
      await expect(dialog).toBeHidden()
    }
  })

  test('an invoice opens with its lines and downloads as a PDF', async () => {
    await open('/admin/billing')
    const first = page.getByTestId('invoice').first()
    await expect(page.getByRole('heading', { name: 'Invoices' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    test.skip((await first.count()) === 0, 'The rehearsal store has no invoices to open.')
    await first.getByRole('link').click()
    await page.waitForURL(/\/admin\/billing\/invoices\/[0-9a-f-]{36}$/)
    await expect(page.getByRole('heading', { name: 'Lines' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Payments' })).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download PDF' }).click()
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/)
  })

  test('create a publishable key, edit its origins, rotate it and revoke it', async () => {
    await open('/admin/developers')
    await expect(
      page.getByRole('heading', { name: 'Developers: API keys', level: 1 }),
    ).toBeVisible()
    await page.getByRole('button', { name: /New key/ }).click()
    const form = page.getByRole('form', { name: 'New API key' })
    await form.getByLabel(/^Name/).fill(KEY_NAME)
    await form.getByLabel('Allowed origins').fill(`https://one-${run}.example.com`)
    await form.getByRole('button', { name: 'Create key' }).click()
    const secret = page.getByTestId('one-time-secret')
    await expect(secret).toContainText('pk_test_')
    await page.getByRole('button', { name: 'I have saved it' }).click()
    await expect(secret).toBeHidden()
    const row = page.getByTestId('api-key').filter({ hasText: KEY_NAME })
    await expect(row).toHaveCount(1)
    await expect(row.getByText(`https://one-${run}.example.com`)).toBeVisible()
    await expect(row.getByText('This site runs on this key')).toHaveCount(0)

    await page.getByRole('button', { name: `Edit ${KEY_NAME}` }).click()
    const edit = page.getByRole('form', { name: `Edit ${KEY_NAME}` })
    await edit.getByLabel('Allowed origins').fill(`https://two-${run}.example.com`)
    await edit.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText(`${KEY_NAME} was saved.`)).toBeVisible()
    await expect(row.getByText(`https://two-${run}.example.com`)).toBeVisible()

    // Rotate, and revoke the old key at once so only one key is left to clean up.
    await page.getByRole('button', { name: `Rotate ${KEY_NAME}` }).click()
    const rotate = page.getByRole('form', { name: `Rotate ${KEY_NAME}` })
    await rotate.getByLabel('Keep the old key working for').selectOption('0')
    await rotate.getByRole('button', { name: 'Rotate the key' }).click()
    await expect(page.getByTestId('one-time-secret')).toContainText('pk_test_')
    await page.getByRole('button', { name: 'I have saved it' }).click()
    await expect(row.filter({ hasText: 'Active' })).toHaveCount(1)

    await page.getByRole('button', { name: `Revoke ${KEY_NAME}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke the key' }).click()
    await expect(page.getByText(`${KEY_NAME} was revoked.`)).toBeVisible()
    await expect(row.filter({ hasText: 'Active' })).toHaveCount(0)
  })

  test('create a webhook endpoint, ping it, rotate its secret and delete it', async () => {
    await open('/admin/developers/webhooks')
    await expect(page.getByText(/refuses local and private addresses/)).toBeVisible()
    await page.getByRole('button', { name: /New endpoint/ }).click()
    const form = page.getByRole('form', { name: 'New endpoint' })
    await form.getByLabel(/^Address/).fill(HOOK_URL)
    await form.getByLabel(/product\.updated/).check()
    await form.getByLabel(/stock\.low/).check()
    await form.getByRole('button', { name: 'Create endpoint' }).click()
    const created = page.getByRole('dialog', { name: /was created/ })
    const refused = page.getByTestId('toast-error')
    await expect(created.or(refused)).toBeVisible()
    if (await refused.isVisible()) {
      test.skip(
        true,
        `The API refused ${HOOK_URL} (probably no DNS while offline): ${await refused.innerText()}`,
      )
    }
    await expect(created.getByTestId('one-time-secret')).toContainText('whsec_')
    await expect(created.getByText(/HAATBASE_WEBHOOK_SECRET/)).toBeVisible()
    await created.getByRole('button', { name: 'I have saved it' }).click()

    await page.getByRole('link', { name: HOOK_URL }).click()
    await page.waitForURL(/\/admin\/developers\/webhooks\/[0-9a-f-]{36}$/)
    await page.getByRole('button', { name: 'Send test ping' }).click()
    await expect(page.getByText(/A test ping was queued/)).toBeVisible()
    await expect(page.getByTestId('delivery').filter({ hasText: 'ping' }).first()).toBeVisible({
      timeout: 30_000,
    })

    await page.getByRole('button', { name: 'Rotate secret' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Rotate the secret' }).click()
    await expect(page.getByTestId('one-time-secret')).toContainText('whsec_')
    await page.getByRole('button', { name: 'I have saved it' }).click()

    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete the endpoint' }).click()
    await page.waitForURL(/\/admin\/developers\/webhooks$/)
    await expect(page.getByRole('link', { name: HOOK_URL })).toHaveCount(0)
  })

  test('the messages and audit log pages load, and a filter stays in the address', async () => {
    await open('/admin/developers/messages')
    await expect(
      page.getByRole('heading', { name: 'Developers: Messages', level: 1 }),
    ).toBeVisible()
    await page.getByLabel('Channel').selectOption('email')
    await expect(page).toHaveURL(/channel=email/)
    await page.reload()
    await expect(page.getByLabel('Channel')).toHaveValue('email')

    await open('/admin/developers/audit-log')
    await expect(
      page.getByRole('heading', { name: 'Developers: Audit log', level: 1 }),
    ).toBeVisible()
    await page.getByLabel('Action starts with').fill('api_key.')
    await expect(page).toHaveURL(/action=api_key\./)
    await expect(page.getByTestId('audit-entry').first()).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Action starts with')).toHaveValue('api_key.')
  })

  test('the new pages fit 360 px', async () => {
    await page.setViewportSize({ width: 360, height: 800 })
    for (const path of [
      '/admin/billing',
      '/admin/developers',
      '/admin/developers/webhooks',
      '/admin/developers/messages',
      '/admin/developers/audit-log',
      '/admin',
    ]) {
      await open(path)
      await page.waitForLoadState('networkidle')
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(wide, `${path} scrolls sideways at 360 px`).toBeLessThanOrEqual(0)
    }
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  test('the dashboard shows the setup checklist and the live mode status', async () => {
    await open('/admin')
    await expect(page.getByTestId('setup-checklist')).toBeVisible()
    await expect(page.getByText(/Getting set up/)).toBeVisible()
    await expect(page.getByTestId('live-mode')).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Live mode:/ })).toBeVisible()
    // Read only: the request is never sent here.
  })

  test('a signed product event makes the storefront show the new price at once', async () => {
    const shop = await context.newPage()
    const post = (body: string, headers: Record<string, string>) =>
      context.request.post('/api/webhooks/haatbase', { data: body, headers })
    const event = (id: string) =>
      JSON.stringify({
        id,
        type: 'product.updated',
        createdAt: new Date().toISOString(),
        env: 'test',
        data: { slug: slugOf(PRODUCT), categories: [], collections: [] },
      })
    const send = async (id: string) => {
      const body = event(id)
      return post(body, {
        'content-type': 'application/json',
        'haatbase-event-id': id,
        'haatbase-event-type': 'product.updated',
        'haatbase-signature': signatureHeader(E2E_WEBHOOK_SECRET, body),
      })
    }
    async function setPrice(price: string) {
      await open(`/admin/products/${productId}`)
      await page.getByLabel(/^Price/).fill(price)
      await page.getByRole('button', { name: 'Save product' }).click()
      await expect(page.getByText('Product saved.')).toBeVisible()
    }

    // Our own product, published at 450.
    await open('/admin/products/new')
    await page
      .getByLabel(/^Title/)
      .first()
      .fill(PRODUCT)
    await page.getByLabel(/^Price/).fill('450')
    await page.getByLabel('Opening stock').fill('10')
    await page.getByRole('button', { name: 'Create product' }).click()
    await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}$/)
    productId = page.url().split('/').pop() as string
    await page.getByLabel('Status').selectOption('active')
    await page.getByRole('button', { name: 'Save product' }).click()
    await expect(page.getByText('Product saved.')).toBeVisible()

    // The shop caches it for a minute: load it so the price is in the cache.
    await shop.goto(`/en/product/${slugOf(PRODUCT)}`)
    await expect(shop.getByText('৳450').first()).toBeVisible()

    // Change the price in the panel (no webhook reaches a local site) and the shop is still old.
    await setPrice('550')
    await shop.reload()
    await expect(shop.getByText('৳450').first()).toBeVisible()

    // A bad signature and a missing one are refused with nothing said.
    const bad = await post(event('bad-1'), {
      'haatbase-signature': `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}`,
    })
    expect(bad.status()).toBe(401)
    expect(await bad.text()).toBe('')
    expect((await post(event('bad-2'), {})).status()).toBe(401)
    await shop.reload()
    await expect(shop.getByText('৳450').first()).toBeVisible()

    // The signed event refreshes it at once.
    expect((await send(`e2e-${run}-1`)).status()).toBe(200)
    await shop.reload()
    await expect(shop.getByText('৳550').first()).toBeVisible()

    // Restore the price and send the event again.
    await setPrice('450')
    expect((await send(`e2e-${run}-2`)).status()).toBe(200)
    await shop.reload()
    await expect(shop.getByText('৳450').first()).toBeVisible()
    await shop.close()

    // Clean up the product.
    await page.goto(`/admin/products/${productId}`)
    await page.getByRole('button', { name: 'Delete this product' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete product' }).click()
    await page.waitForURL(/\/admin\/products$/)
    productId = ''
    expect(problems).toEqual([])
  })
})
