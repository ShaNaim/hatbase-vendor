import { existsSync, mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import sharp from 'sharp'

/**
 * The store admin against the REAL local API and its worker, on the rehearsal store, in the TEST
 * environment. It signs in as the rehearsal owner with E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD
 * (in `.env.local`, never committed); without them every test is skipped.
 *
 * The API allows 5 sign-ins per 15 minutes per email, so the run signs in at most once and keeps
 * the session in `e2e/.auth/staff.json` (git-ignored) for the next run; a stale one falls back to
 * signing in again. Everything the tests create is deleted by the tests themselves (and again in
 * `afterAll` if one stopped halfway), so reruns stay tidy.
 */
const EMAIL = process.env.E2E_STAFF_EMAIL
const PASSWORD = process.env.E2E_STAFF_PASSWORD
const AUTH = 'e2e/.auth/staff.json'

const run = Date.now().toString(36)
const PRODUCT = `E2E Diya ${run}`
const CATEGORY = `E2E Cat ${run}`
const COLLECTION = `E2E Collection ${run}`
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

test.describe('store admin', () => {
  test.skip(
    !EMAIL || !PASSWORD,
    'Staff e2e skipped: set E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD in .env.local (see the README, "Staff e2e").',
  )
  test.describe.configure({ mode: 'serial' })

  let context: BrowserContext
  let page: Page
  let origin: string
  let productId = ''
  let collectionId = ''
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
      // The browser logs every 4xx answer as a console error; those are answers, not bugs.
      if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text())
    })
  })

  test.afterAll(async () => {
    // A safety net for a run that stopped halfway: delete what is left, through the same handler.
    const del = async (path: string) =>
      page.request.delete(`/admin/api/${path}`, { headers: { origin } }).catch(() => undefined)
    if (collectionId) await del(`collections/${collectionId}`)
    if (productId) await del(`products/${productId}`)
    try {
      mkdirSync('e2e/.auth', { recursive: true })
      await context.storageState({ path: AUTH })
    } catch {
      /* keeping the session is a convenience */
    }
    await context.close()
  })

  async function signIn(next: string) {
    await page.goto(next)
    if (new URL(page.url()).pathname.startsWith('/admin/login')) {
      await page.getByLabel('Email').fill(EMAIL as string)
      await page.getByLabel('Password').fill(PASSWORD as string)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await page.waitForURL((u) => !u.pathname.startsWith('/admin/login'))
    }
  }

  test('staff sign in and see the dashboard', async () => {
    await signIn('/admin')
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Recent orders' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Low stock' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Plan usage' })).toBeVisible()
    await expect(page.getByTestId('stat-orders-today')).toBeVisible()
    await expect(page.getByRole('img', { name: /Revenue per day/ })).toBeVisible()
    // Plan usage shows the product count against its limit.
    await expect(page.getByRole('progressbar', { name: /Products used/ })).toBeVisible()
    await expect(
      page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: 'Products' }),
    ).toBeVisible()
  })

  test('create a product, add two variants and a picture, then publish it', async () => {
    await page.goto('/admin/products/new')
    await page
      .getByLabel(/^Title/)
      .first()
      .fill(PRODUCT)
    await page.getByLabel(/^Price/).fill('450')
    await page.getByLabel('Opening stock').fill('10')
    await page.getByRole('button', { name: 'Create product' }).click()
    await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}$/)
    productId = page.url().split('/').pop() as string
    await expect(page.getByRole('heading', { name: PRODUCT, level: 1 })).toBeVisible()

    // Two variants from one option.
    await page.getByLabel('Option 1 name').fill('Size')
    await page.getByLabel('Values').fill('Small, Large')
    await page.getByRole('button', { name: 'Save options' }).click()
    await expect(page.getByText('Options saved.')).toBeVisible()
    await expect(page.getByTestId('variant-card')).toHaveCount(2)
    const large = page.getByRole('form', { name: 'Variant Large' })
    await large.getByLabel(/^Price/).fill('650')
    await large.getByRole('button', { name: 'Save Large' }).click()
    await expect(page.getByText('Saved Large.')).toBeVisible()
    await expect(large.getByText('৳650')).toBeVisible()
    const small = page.getByRole('form', { name: 'Variant Small' })
    await small.getByLabel(/^Price/).fill('450')
    await small.getByRole('button', { name: 'Save Small' }).click()

    // One generated picture, sent straight from the browser to storage.
    const png = await sharp({
      create: { width: 320, height: 320, channels: 3, background: '#a8431f' },
    })
      .png()
      .toBuffer()
    await page
      .locator('#image-files')
      .setInputFiles({ name: 'e2e-diya.png', mimeType: 'image/png', buffer: png })
    await expect(page.getByText('1 picture added.')).toBeVisible({ timeout: 60_000 })
    await expect(page.getByTestId('product-image')).toHaveCount(1)

    // Publish.
    await page.getByLabel('Status').selectOption('active')
    await page.getByRole('button', { name: 'Save product' }).click()
    await expect(page.getByText('Product saved.')).toBeVisible()

    // The shop shows it.
    const shop = await context.newPage()
    await shop.goto(`/en/product/${slugOf(PRODUCT)}`)
    await expect(shop.getByRole('heading', { name: PRODUCT, level: 1 })).toBeVisible()
    await expect(shop.getByText('৳450').first()).toBeVisible()
    await shop.close()
  })

  test('adjust the stock of a variant', async () => {
    await page.goto(`/admin/products/${productId}`)
    const small = page.getByRole('form', { name: 'Variant Small' })
    await small.getByRole('button', { name: 'Adjust stock' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Set the exact number').check()
    await dialog.getByLabel('New stock').fill('25')
    await dialog.getByLabel('Note (optional)').fill('e2e count')
    await dialog.getByRole('button', { name: 'Save stock' }).click()
    await expect(page.getByText('Stock of Small is now 25.')).toBeVisible()
    await expect(small.getByText('25 in stock')).toBeVisible()
  })

  test('create a category and put the product in it', async () => {
    await page.goto('/admin/categories')
    await page.getByRole('button', { name: 'New category' }).click()
    await page.getByRole('dialog').getByLabel(/^Name/).first().fill(CATEGORY)
    await page.getByRole('dialog').getByRole('button', { name: 'Create category' }).click()
    await expect(page.getByText('Category created.')).toBeVisible()
    await expect(page.getByText(CATEGORY, { exact: true })).toBeVisible()

    await page.goto(`/admin/products/${productId}`)
    await page.getByRole('checkbox', { name: CATEGORY }).check()
    await page.getByRole('button', { name: 'Save product' }).click()
    await expect(page.getByText('Product saved.')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('checkbox', { name: CATEGORY })).toBeChecked()
  })

  test('add the product to a new collection', async () => {
    await page.goto('/admin/collections')
    await page.getByRole('button', { name: 'New collection' }).click()
    await page
      .getByRole('dialog')
      .getByLabel(/^Title/)
      .fill(COLLECTION)
    await page.getByRole('dialog').getByRole('button', { name: 'Create collection' }).click()
    await page.waitForURL(/\/admin\/collections\/[0-9a-f-]{36}$/)
    collectionId = page.url().split('/').pop() as string
    await page.getByLabel('Search products').fill(PRODUCT)
    await page.getByRole('button', { name: `Add ${PRODUCT}` }).click()
    await page.getByRole('button', { name: 'Save products' }).click()
    await expect(page.getByText('Collection products saved.')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('collection-members').getByText(PRODUCT)).toBeVisible()
  })

  test('export the products as CSV', async () => {
    await page.goto('/admin/products/csv')
    const canExport = await page.getByRole('button', { name: 'Export to CSV' }).isVisible()
    test.skip(!canExport, 'The plan has no CSV export.')
    await page.getByRole('button', { name: 'Export to CSV' }).click()
    const link = page.getByRole('link', { name: 'Download the CSV' })
    await expect(link).toBeVisible({ timeout: 90_000 })
    const csv = await page.request.get((await link.getAttribute('href')) as string)
    expect(csv.ok()).toBe(true)
    expect(await csv.text()).toContain(slugOf(PRODUCT))
  })

  test('the main pages do not scroll sideways at 360 px', async () => {
    await page.setViewportSize({ width: 360, height: 740 })
    for (const path of [
      '/admin',
      '/admin/products',
      `/admin/products/${productId}`,
      '/admin/products/csv',
      '/admin/categories',
      '/admin/collections',
      `/admin/collections/${collectionId}`,
    ]) {
      await page.goto(path)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0)
    }
    await page.setViewportSize({ width: 1280, height: 800 })
  })

  test('clean up: delete the collection, the category and the product', async () => {
    await page.goto(`/admin/collections/${collectionId}`)
    await page.getByRole('button', { name: 'Delete this collection' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete collection' }).click()
    await page.waitForURL(/\/admin\/collections$/)
    collectionId = ''

    await page.goto('/admin/categories')
    await page.getByRole('button', { name: `Delete ${CATEGORY}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete category' }).click()
    await expect(page.getByText('Category deleted.')).toBeVisible()
    await expect(page.getByText(CATEGORY, { exact: true })).toHaveCount(0)

    await page.goto(`/admin/products/${productId}`)
    await page.getByRole('button', { name: 'Delete this product' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete product' }).click()
    await page.waitForURL(/\/admin\/products$/)
    productId = ''
    await page.getByLabel('Search').fill(PRODUCT)
    await expect(page.getByText('No products match.')).toBeVisible()
  })

  test('no script errors happened', () => {
    expect(problems).toEqual([])
  })
})
