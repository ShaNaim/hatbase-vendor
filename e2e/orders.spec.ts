import { readFileSync } from 'node:fs'
import { existsSync, mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/**
 * Orders, customers and coupons in the store admin, against the REAL local API and its worker,
 * on the rehearsal store in the TEST environment. Like `admin.spec.ts` it signs in with
 * E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD (skipped without them) and reuses the saved session in
 * `e2e/.auth/staff.json`, because sign-in is limited to 5 per 15 minutes.
 *
 * A shopper places a guest cash-on-delivery order; staff confirm it by hand, add a note, ship it,
 * deliver it, mark the cash paid, open the customer, and download the invoice. A coupon is made,
 * used in a storefront cart and deleted. Two shopper carts in all (the API allows 30 per IP per
 * 10 minutes), so do not rerun this in a loop; on a 429, wait.
 */
const EMAIL = process.env.E2E_STAFF_EMAIL
const PASSWORD = process.env.E2E_STAFF_PASSWORD
const AUTH = 'e2e/.auth/staff.json'

const run = Date.now().toString(36)
const BUYER = `E2E Buyer ${run}`
const PHONE_BUYER = '01712345678'
const COUPON = `E2E${run}`.toUpperCase()
const MANUAL = `E2E Phone ${run}`
const PLENTY = 'diya-set-of-6'

/** Today in Bangladesh time, as the date boxes want it. */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date())

test.describe('store admin: orders, customers and coupons', () => {
  test.skip(
    !EMAIL || !PASSWORD,
    'Staff e2e skipped: set E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD in .env.local (see the README, "Staff e2e").',
  )
  test.describe.configure({ mode: 'serial' })

  let staffContext: BrowserContext
  let shopperContext: BrowserContext
  let page: Page
  let shop: Page
  let origin: string
  let orderUrl = ''
  let orderNumber = ''
  /** The Dhaka day the order was placed: "today" may have moved on by the time staff filter. */
  let placedDay = ''
  let couponId = ''
  const problems: string[] = []

  test.beforeAll(async ({ browser, baseURL }) => {
    origin = baseURL as string
    staffContext = await browser.newContext({
      baseURL,
      ...(existsSync(AUTH) ? { storageState: AUTH } : {}),
    })
    shopperContext = await browser.newContext({ baseURL })
    page = await staffContext.newPage()
    shop = await shopperContext.newPage()
    page.on('pageerror', (e) => problems.push(String(e)))
    page.on('console', (m) => {
      // The browser logs every 4xx answer as a console error; those are answers, not bugs.
      if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text())
    })
  })

  test.afterAll(async () => {
    // A safety net for a run that stopped halfway: delete the coupon through the same handler.
    if (couponId)
      await page.request
        .delete(`/admin/api/coupons/${couponId}`, { headers: { origin } })
        .catch(() => undefined)
    try {
      mkdirSync('e2e/.auth', { recursive: true })
      await staffContext.storageState({ path: AUTH })
    } catch {
      /* keeping the session is a convenience */
    }
    await staffContext.close()
    await shopperContext.close()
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

  async function addToShopperCart() {
    await shop.goto(`/en/product/${PLENTY}`)
    await shop.getByRole('button', { name: 'Add to cart' }).click()
    await expect(shop.getByRole('status').filter({ hasText: 'to your cart' })).toBeVisible()
  }

  test('a shopper places a guest cash-on-delivery order', async () => {
    await addToShopperCart()
    await shop.goto('/en/checkout')
    await shop.getByLabel('Phone number').fill(PHONE_BUYER)
    await shop.getByLabel('Full name').fill(BUYER)
    await shop.getByLabel('Address', { exact: true }).fill('House 12, Road 3, Dhanmondi')
    await shop.getByLabel('District').selectOption('Dhaka')
    await expect(shop.getByRole('radio', { name: /Standard delivery/ })).toBeChecked()
    await expect(shop.getByRole('radio', { name: /Cash on delivery/ })).toBeChecked()
    placedDay = today()
    await shop.getByRole('button', { name: 'Place order' }).click()
    await expect(shop).toHaveURL(/\/en\/order\/[0-9a-f-]{36}$/)
    const heading = await shop.getByRole('heading', { level: 1 }).innerText()
    orderNumber = /#(\d+)/.exec(heading)?.[1] ?? ''
    expect(orderNumber).not.toBe('')
  })

  test('staff find the order in the list with filters kept in the address', async () => {
    await signIn('/admin/orders')
    await expect(page.getByRole('heading', { name: 'Orders', level: 1 })).toBeVisible()
    await page.getByLabel('Search').fill(BUYER)
    await expect(page).toHaveURL(/q=E2E\+Buyer|q=E2E%20Buyer/)
    const row = page.getByTestId('order-row').filter({ hasText: BUYER })
    await expect(row).toHaveCount(1)
    await expect(row.getByText('Awaiting confirmation')).toBeVisible()
    await expect(row.getByText('Cash on delivery')).toBeVisible()
    await expect(row.getByText(/^৳[\d,]+/)).toBeVisible()

    // Filters narrow it, a reload keeps them, and a wrong one finds nothing.
    await page.getByLabel('Status', { exact: true }).selectOption('pending')
    await page.getByLabel('Payment method').selectOption('cod')
    await page.getByLabel('Source').selectOption('storefront')
    await page.getByLabel('Placed from').fill(placedDay)
    await page.getByLabel('Placed until').fill(placedDay)
    await expect(row).toHaveCount(1)
    // Every filter is in the address (the box updates it a moment after each change).
    await expect(page).toHaveURL(/status=pending/)
    await expect(page).toHaveURL(/paymentMethod=cod/)
    await expect(page).toHaveURL(/source=storefront/)
    await expect(page).toHaveURL(new RegExp(`from=${placedDay}`))
    await expect(page).toHaveURL(new RegExp(`to=${placedDay}`))
    await page.reload()
    await expect(page.getByLabel('Status', { exact: true })).toHaveValue('pending')
    await expect(page.getByTestId('order-row').filter({ hasText: BUYER })).toHaveCount(1)
    await page.getByLabel('Status', { exact: true }).selectOption('delivered')
    await expect(page.getByText('No orders match.')).toBeVisible()
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await page.getByLabel('Search').fill(BUYER)
    await row.getByRole('link', { name: `Order #${orderNumber}` }).click()
    await page.waitForURL(/\/admin\/orders\/[0-9a-f-]{36}$/)
    orderUrl = new URL(page.url()).pathname
    await expect(
      page.getByRole('heading', { name: `Order #${orderNumber}`, level: 1 }),
    ).toBeVisible()
  })

  test('confirm it by hand and add a note', async () => {
    await page.goto(orderUrl)
    await expect(page.getByTestId('order-item')).toHaveCount(1)
    await expect(page.getByTestId('order-total')).toContainText('৳')
    await expect(page.getByRole('main').getByText('House 12, Road 3, Dhanmondi')).toBeVisible()
    // Only the moves the state machine allows from "pending" are offered.
    const status = page.getByRole('region', { name: 'Status' })
    await expect(status.getByRole('button')).toHaveText(['Confirm by hand', 'Cancel order'])
    await status.getByRole('button', { name: 'Confirm by hand' }).click()
    await expect(page.getByText('Order confirmed.')).toBeVisible()
    await expect(status.getByRole('button')).toHaveText(['Start processing', 'Cancel order'])

    await page.getByLabel('Add a note').fill(`E2E note ${run}`)
    await page.getByRole('button', { name: 'Add note' }).click()
    await expect(page.getByText('Note added.')).toBeVisible()
    const timeline = page.getByTestId('timeline-event')
    await expect(timeline.filter({ hasText: `E2E note ${run}` })).toContainText('Staff only')
    await expect(timeline.filter({ hasText: 'Pending → Confirmed' })).toHaveCount(1)
  })

  test('cancel asks first; keeping the order changes nothing', async () => {
    await page.goto(orderUrl)
    await page.getByRole('button', { name: 'Cancel order' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Cancel order?' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Keep it as it is' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(
      page
        .getByRole('region', { name: 'Status' })
        .getByRole('button', { name: 'Start processing' }),
    ).toBeVisible()
  })

  test('create a shipment, then mark it delivered', async () => {
    await page.goto(orderUrl)
    await page.getByRole('button', { name: 'Add shipment' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Add shipment' }).click()
    await expect(dialog.getByLabel(/^Courier/)).toHaveAttribute('aria-invalid', 'true')
    await dialog.getByLabel(/^Courier/).fill('E2E Courier')
    await dialog.getByLabel('Tracking number').fill('E2E-TRACK-1')
    await dialog.getByLabel('Tracking link').fill('https://courier.example/track/E2E-TRACK-1')
    await dialog.getByRole('button', { name: 'Add shipment' }).click()
    await expect(page.getByText('Shipment added.')).toBeVisible()
    const shipment = page.getByTestId('shipment')
    await expect(shipment).toContainText('E2E Courier')
    await expect(shipment).toContainText('In transit')
    await expect(shipment.getByRole('link', { name: 'Track this parcel' })).toHaveAttribute(
      'href',
      'https://courier.example/track/E2E-TRACK-1',
    )
    // The shipment took the order through processing to shipped.
    await expect(page.getByRole('main').getByText('Shipped', { exact: true }).first()).toBeVisible()

    // Update the tracking number.
    await shipment.getByRole('button', { name: 'Update shipment' }).click()
    await page.getByRole('dialog').getByLabel('Tracking number').fill('E2E-TRACK-2')
    await page.getByRole('dialog').getByRole('button', { name: 'Save shipment' }).click()
    await expect(page.getByText('Shipment saved.')).toBeVisible()
    await expect(shipment).toContainText('E2E-TRACK-2')

    const status = page.getByRole('region', { name: 'Status' })
    await expect(status.getByRole('button')).toHaveText(['Mark as delivered'])
    await status.getByRole('button', { name: 'Mark as delivered' }).click()
    await expect(page.getByText('Order marked delivered.')).toBeVisible()
    await expect(
      status.getByText(/There is no further move|Mark as returned/).first(),
    ).toBeVisible()
  })

  test('mark the cash as paid, and refunds are not offered for unpaid money', async () => {
    await page.goto(orderUrl)
    await expect(page.getByRole('button', { name: 'Refund money' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Mark cash as paid' }).click()
    const dialog = page.getByRole('dialog')
    // A partial amount is refused here, before any call.
    await dialog.getByLabel(/^Amount collected/).fill('1')
    await dialog.getByRole('button', { name: 'Mark as paid' }).click()
    await expect(dialog.getByText(/only accepts the full amount/)).toBeVisible()
    const total = (await page.getByTestId('order-total').innerText()).replace(/[^\d.]/g, '')
    await dialog.getByLabel(/^Amount collected/).fill(total)
    await dialog.getByRole('button', { name: 'Mark as paid' }).click()
    await expect(page.getByText('Cash recorded as paid.')).toBeVisible()
    await expect(page.getByTestId('payment')).toContainText('paid')
    await expect(page.getByRole('main').getByText('Paid', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mark cash as paid' })).toHaveCount(0)
    // Now there is money to give back.
    await expect(page.getByRole('button', { name: 'Refund money' })).toBeVisible()
  })

  test('refund part of the cash once, with one idempotency key', async () => {
    await page.goto(orderUrl)
    const keys: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/refunds')) {
        keys.push(r.headers()['idempotency-key'] ?? '')
      }
    })
    await page.getByRole('button', { name: 'Refund money' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/^Amount/).fill('1.50')
    await dialog.getByLabel(/^Reason/).fill('E2E goodwill')
    await dialog.getByRole('button', { name: 'Refund', exact: true }).dblclick()
    await expect(page.getByText(/Refund of ৳1.50 recorded/)).toBeVisible()
    expect(keys).toHaveLength(1)
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
    const refund = page.getByTestId('refund')
    await expect(refund).toHaveCount(1)
    await expect(refund).toContainText('৳1.50')
    await expect(refund).toContainText('Refunded in cash')
    await expect(page.getByRole('main').getByText('Partly refunded').first()).toBeVisible()
  })

  test('a guest order has no customer page; a registered customer opens from their order', async () => {
    await page.goto(orderUrl)
    await expect(page.getByText('Guest checkout: no account.')).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: BUYER })).toHaveCount(0)

    // Registered customers come from the account tests (or any earlier shopper who signed up).
    const res = await page.request.get('/admin/api/customers?limit=100')
    expect(res.ok()).toBe(true)
    const rows = (
      (await res.json()) as { data: { id: string; name: string; ordersCount: number }[] }
    ).data
    const known = rows.find((c) => c.ordersCount > 0)
    test.skip(!known, 'No registered customer with an order yet: run the account e2e first.')
    if (!known) return
    await page.goto(`/admin/customers/${known.id}`)
    await expect(page.getByRole('heading', { name: known.name, level: 1 })).toBeVisible()
    const history = page.getByTestId('customer-order')
    await expect(history.first()).toBeVisible()
    await history
      .first()
      .getByRole('link', { name: /^Order #/ })
      .click()
    await page.waitForURL(/\/admin\/orders\/[0-9a-f-]{36}$/)
    // ...and back to the customer from the order.
    await page.getByRole('main').getByRole('link', { name: known.name, exact: true }).click()
    await page.waitForURL(`**/admin/customers/${known.id}`)

    // Tags save and are put back; disabling asks first (and is not done here).
    const tags = page.getByLabel('Tags')
    const before = await tags.inputValue()
    await tags.fill(`${before ? `${before}, ` : ''}e2e-${run}`)
    await page.getByRole('button', { name: 'Save customer' }).click()
    await expect(page.getByText('Customer saved.')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Tags')).toHaveValue(new RegExp(`e2e-${run}`))
    await page.getByLabel('Tags').fill(before)
    await page.getByRole('button', { name: 'Save customer' }).click()
    await expect(page.getByText('Customer saved.').first()).toBeVisible()
    await page.getByLabel('Account').selectOption('disabled')
    await page.getByRole('button', { name: 'Save customer' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: `Disable ${known.name}?` })).toBeVisible()
    await dialog.getByRole('button', { name: 'Keep it' }).click()
    await page.reload()
    await expect(page.getByLabel('Account')).toHaveValue('active')

    // The list finds them by search.
    await page.goto('/admin/customers')
    await page.getByLabel('Search').fill(known.name)
    await expect(
      page.getByTestId('customer-row').filter({ hasText: known.name }).first(),
    ).toBeVisible()
  })

  test('the invoice downloads as a real PDF', async () => {
    await page.goto(orderUrl)
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download invoice (PDF)' }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/\.pdf$/)
    const path = await file.path()
    const bytes = readFileSync(path)
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(bytes.length).toBeGreaterThan(1000)
    await expect(page.getByText(/Invoice .*\.pdf downloaded\./)).toBeVisible()
  })

  test('create a coupon, use it in the storefront cart, then delete it', async () => {
    await page.goto('/admin/coupons')
    await expect(page.getByRole('heading', { name: 'Coupons', level: 1 })).toBeVisible()
    await page.getByRole('link', { name: 'New coupon' }).click()
    // An empty form says what is wrong and focuses the first problem.
    await page.getByRole('button', { name: 'Create coupon' }).click()
    await expect(page.getByLabel(/^Code/)).toBeFocused()
    await expect(page.getByLabel(/^Code/)).toHaveAttribute('aria-invalid', 'true')
    await page.getByLabel(/^Code/).fill(COUPON)
    await page.getByLabel(/^Percentage off/).fill('15')
    await page.getByLabel('Total uses').fill('5')
    await page.getByLabel('Uses per customer').fill('1')
    await page.getByRole('button', { name: 'Create coupon' }).click()
    await page.waitForURL(/\/admin\/coupons$/)
    const row = page.getByTestId('coupon-row').filter({ hasText: COUPON })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('15% off')
    await row.getByRole('link', { name: COUPON }).click()
    couponId = new URL(page.url()).pathname.split('/').pop() as string
    await expect(page.getByLabel(/^Percentage off/)).toHaveValue('15')

    // The same code again is refused on the code field.
    await page.goto('/admin/coupons/new')
    await page.getByLabel(/^Code/).fill(COUPON)
    await page.getByLabel(/^Percentage off/).fill('5')
    await page.getByRole('button', { name: 'Create coupon' }).click()
    await expect(page.getByText('Another coupon already uses this code.')).toBeVisible()

    // It works in the storefront cart.
    await addToShopperCart()
    await shop.goto('/en/cart')
    await shop.getByLabel('Have a coupon code?').fill(COUPON.toLowerCase())
    await shop.getByRole('button', { name: 'Apply' }).click()
    await expect(shop.getByRole('complementary').getByText(`Discount (${COUPON})`)).toBeVisible()

    // Delete it, after confirming.
    await page.goto('/admin/coupons')
    await page.getByLabel('Search').fill(COUPON)
    await page.getByRole('button', { name: `Delete ${COUPON}` }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete coupon' }).click()
    await expect(page.getByText(`Coupon ${COUPON} deleted.`)).toBeVisible()
    await expect(page.getByTestId('coupon-row').filter({ hasText: COUPON })).toHaveCount(0)
    couponId = ''

    // The cart no longer gives the discount.
    await shop.reload()
    await expect(shop.getByRole('complementary').getByText(`Discount (${COUPON})`)).toHaveCount(0)
    await shop
      .getByRole('button', { name: /Remove/ })
      .first()
      .click()
  })

  test('a phone order is placed once, then cancelled', async () => {
    await page.goto('/admin/orders/new')
    await page.getByLabel('Find a product').fill('diya')
    await page.getByRole('button', { name: 'Choose variant' }).first().click()
    await page.getByRole('button', { name: /^Add / }).first().click()
    await expect(page.getByTestId('manual-line')).toHaveCount(1)
    await page.getByLabel(/^Phone number/).fill('01812345678')
    await page.getByLabel(/^Full name/).fill(MANUAL)
    await page.getByLabel(/^Address\s*\*?$/).fill('Flat 4B, Road 9, Banani')
    await page.getByLabel(/^District/).selectOption('Dhaka')
    const shipping = page.getByLabel(/^Shipping\s*\*?$/)
    const rate = shipping.locator('option', { hasText: /Standard|Dhaka/ }).first()
    if (await rate.count()) await shipping.selectOption({ index: 1 })
    else await shipping.selectOption('manual')
    if ((await shipping.inputValue()) === 'manual')
      await page.getByLabel(/^Shipping charge/).fill('60')
    const keys: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/admin/api/orders'))
        keys.push(r.headers()['idempotency-key'] ?? '')
    })
    await page.getByRole('button', { name: 'Place order' }).dblclick()
    await page.waitForURL(/\/admin\/orders\/[0-9a-f-]{36}$/)
    expect(keys).toHaveLength(1)
    await expect(page.getByRole('main').getByText('Staff (manual)').first()).toBeVisible()
    await expect(page.getByRole('main').getByText(MANUAL).first()).toBeVisible()

    // Cancel it so the stock goes back; the dialog asks first.
    await page.getByRole('button', { name: 'Cancel order' }).click()
    await page
      .getByRole('dialog')
      .getByLabel(/Reason/)
      .fill('e2e clean up')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel order' }).click()
    await expect(page.getByText('Order marked cancelled.')).toBeVisible()
    await expect(
      page.getByTestId('timeline-event').filter({ hasText: 'e2e clean up' }),
    ).toHaveCount(1)
  })

  test('orders, customers and coupons do not scroll sideways at 360 px and have 44 px buttons', async () => {
    await page.setViewportSize({ width: 360, height: 740 })
    for (const path of [
      '/admin/orders',
      orderUrl,
      '/admin/orders/new',
      '/admin/customers',
      '/admin/coupons',
      '/admin/coupons/new',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0)
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('main button, main a, main input, main select')]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            const input = el as HTMLInputElement
            return r.width > 0 && input.type !== 'checkbox' && r.height < 43.5
          })
          .map((el) => `${el.tagName} ${(el.textContent ?? '').trim().slice(0, 30)}`),
      )
      expect(small, `${path} has small targets`).toEqual([])
    }
    // Orders are cards: the number, the customer and the total are all on screen.
    await page.goto('/admin/orders')
    const first = page.getByTestId('order-row').first()
    await expect(first).toBeVisible()
    const box = await first.boundingBox()
    expect(box?.width).toBeLessThanOrEqual(360)
    await page.setViewportSize({ width: 1280, height: 800 })
  })

  test('no script errors happened', () => {
    expect(problems).toEqual([])
  })
})
