import { expect, test as base, type Page, type Request } from '@playwright/test'

/**
 * Cart, checkout, order and tracking against the REAL local API and its worker.
 *
 * The API limits carts (30) and checkouts (60) per IP per 10 minutes, so each test makes
 * as few as it can. These tests leave orders and carts in the test environment of the store.
 *
 * The cash-on-delivery CODE test needs a phone that is a verified test recipient of the
 * store (README, "Add a free test recipient") in E2E_TEST_PHONE, e.g. +8801700000001.
 * Without it that one test is skipped and says why; no secret key is ever needed here.
 */
const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(String(e)))
    await provide(errors)
  },
})

const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'
const API = (process.env.NEXT_PUBLIC_HAATBASE_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  '',
)
const TEST_PHONE = process.env.E2E_TEST_PHONE
// A simple product with plenty of stock, one with little stock, and the sold-out one of the seed.
const PLENTY = 'diya-set-of-6'
const SCARCE = 'jute-laundry-basket'
const SOLD_OUT = 'large-black-clay-lamp'

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function addToCart(page: Page, slug: string, quantity = 1) {
  await page.goto(`/en/product/${slug}`)
  if (quantity > 1) {
    await page.getByRole('textbox', { name: 'Quantity' }).fill(String(quantity))
  }
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'to your cart' })).toBeVisible()
}

async function fillCheckout(page: Page, phone = '01712345678') {
  await page.getByLabel('Phone number').fill(phone)
  await page.getByLabel('Full name').fill('Rahim Uddin')
  await page.getByLabel('Address', { exact: true }).fill('House 12, Road 3, Dhanmondi')
  await page.getByLabel('District').selectOption('Dhaka')
  await expect(page.getByRole('radio', { name: /Standard delivery/ })).toBeChecked()
}

function checkoutRequests(page: Page) {
  const seen: { key: string | undefined; status?: number; replayed?: boolean }[] = []
  const byRequest = new Map<Request, (typeof seen)[number]>()
  page.on('request', (r) => {
    if (r.url().endsWith('/v1/store/checkout') && r.method() === 'POST') {
      const entry = { key: r.headers()['idempotency-key'] }
      seen.push(entry)
      byRequest.set(r, entry)
    }
  })
  page.on('response', (r) => {
    const entry = byRequest.get(r.request())
    if (entry) {
      entry.status = r.status()
      entry.replayed = r.headers()['idempotent-replayed'] === 'true'
    }
  })
  return seen
}

/**
 * After the gateway the API sends the shopper back to our returnUrl, but only when the
 * publishable key lists this site among its allowed origins (API_FEEDBACK 32). When it does
 * not, the gateway shows a neutral page; we then open the order ourselves, which is where
 * the return would have ended up, so the rest of the flow is still tested.
 */
async function backToShop(page: Page, orderId: string) {
  const returned = await page
    .waitForURL(/\/en\/order\/[0-9a-f-]{36}\?returned=1/, { timeout: 5000 })
    .then(() => true)
    .catch(() => false)
  if (!returned) {
    test.info().annotations.push({
      type: 'note',
      description: 'The gateway did not send the shopper back: the key has no allowed origins.',
    })
    await page.goto(`/en/order/${orderId}?returned=1`)
  }
}

function mailboxOf(phone: string): string {
  return `${phone.replace(/\D/g, '')}@whatsapp.devsink.local`
}

async function messageIds(phone: string): Promise<Set<string>> {
  const found = (await (
    await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${mailboxOf(phone)}`)}&limit=50`,
    )
  ).json()) as { messages?: { ID: string }[] }
  return new Set((found.messages ?? []).map((m) => m.ID))
}

/** The code in the newest message to `phone` that is not in `seen` (older messages hold older codes). */
async function whatsappCode(phone: string, seen: Set<string>): Promise<string | null> {
  for (let i = 0; i < 30; i++) {
    const found = (await (
      await fetch(
        `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${mailboxOf(phone)}`)}&limit=10`,
      )
    ).json()) as { messages?: { ID: string }[] }
    const id = found.messages?.find((m) => !seen.has(m.ID))?.ID
    if (id) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as {
        Text: string
      }
      const code = /\b(\d{6})\b/.exec(msg.Text)?.[1]
      if (code) return code
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  return null
}

test('add to cart, change the quantity, use a coupon, remove it', async ({ page, errors }) => {
  await page.goto('/en')
  // A visitor who never added anything makes no cart request at all.
  const cartCalls: string[] = []
  page.on('request', (r) => r.url().includes('/v1/store/cart') && cartCalls.push(r.url()))
  await page.goto(`/en/product/${PLENTY}`)
  await page.waitForLoadState('networkidle')
  expect(cartCalls).toEqual([])

  await page.getByRole('button', { name: 'One more' }).click()
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Added 2 ×' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Cart, 2 items/ })).toBeVisible()

  await page.getByRole('link', { name: 'View cart' }).click()
  await expect(page).toHaveURL(/\/en\/cart$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your cart')
  const summary = page.getByRole('complementary')
  await expect(summary.getByText('Subtotal')).toBeVisible()
  const total = () => summary.locator('dd').last().innerText()
  const before = await total()

  // Rapid clicks end on the right number.
  const more = page.getByRole('button', { name: 'One more' })
  await more.click()
  await more.click()
  await more.click()
  await expect(page.getByRole('group', { name: /Quantity of/ })).toContainText('5')
  await expect(page.getByRole('link', { name: 'Check out' })).toBeVisible()
  await expect(async () => expect(await total()).not.toBe(before)).toPass()
  await page.reload()
  await expect(page.getByRole('group', { name: /Quantity of/ })).toContainText('5')

  // Coupon errors, then WELCOME10.
  await page.getByLabel('Have a coupon code?').fill('NOPE')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('We do not know that coupon code.')).toBeVisible()
  const withoutCoupon = await total()
  await page.getByLabel('Have a coupon code?').fill('welcome10')
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.getByText('applied')).toBeVisible()
  await expect(summary.getByText('Discount (WELCOME10)')).toBeVisible()
  expect(await total()).not.toBe(withoutCoupon)
  await page.getByRole('button', { name: /Remove\s*WELCOME10/ }).click()
  await expect(page.getByLabel('Have a coupon code?')).toBeVisible()
  expect(await total()).toBe(withoutCoupon)

  // Cart in Bengali: same cart, Bengali digits.
  await page.goto('/bn/cart')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('আপনার কার্ট')
  await expect(page.getByRole('link', { name: 'চেকআউট' })).toBeVisible()

  await page
    .getByRole('button', { name: /Remove|বাদ দিন/ })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: 'আপনার কার্ট খালি' })).toBeVisible()
  // The browser logs every 4xx answer (the wrong coupon on purpose) as a console error.
  expect(errors.filter((e) => !/status of 4\d\d/.test(e))).toEqual([])
})

test('a sold-out product cannot be added, and too many is refused with the stock left', async ({
  page,
}) => {
  await page.goto(`/en/product/${SOLD_OUT}`)
  const button = page.getByRole('button', { name: 'Sold out' })
  await expect(button).toBeDisabled()

  await page.goto(`/en/product/${SCARCE}`)
  await page.getByRole('textbox', { name: 'Quantity' }).fill('99')
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    /Only \d+ (is|are) left in stock/,
  )
})

test('cash on delivery to Dhaka, wrong code, then the right one', async ({ page, errors }) => {
  const requests = checkoutRequests(page)
  await addToCart(page, PLENTY)
  await page.goto('/en/checkout')
  await fillCheckout(page, TEST_PHONE ?? '01712345678')
  await expect(page.getByRole('radio', { name: /Cash on delivery/ })).toBeChecked()
  // Messages already there hold codes for earlier orders.
  const seen = TEST_PHONE ? await messageIds(TEST_PHONE) : new Set<string>()
  await page.getByRole('button', { name: 'Place order' }).click()

  await expect(page).toHaveURL(/\/en\/order\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Order #')
  // The access token is in this browser's storage, never in the address.
  expect(page.url()).not.toMatch(/token/i)
  const stored = await page.evaluate(() =>
    Object.entries(localStorage).filter(([k]) => k.startsWith('haatbase.orders.')),
  )
  expect(stored).toHaveLength(1)
  expect(requests).toHaveLength(1)
  expect(requests[0]?.status).toBe(201)
  // The cart is gone from this browser.
  expect(
    await page.evaluate(() =>
      localStorage.getItem(
        Object.keys(localStorage).find((k) => k.startsWith('haatbase.cart.')) ?? '',
      ),
    ),
  ).toBeNull()

  // A wrong code is explained, and the order stays waiting.
  await expect(
    page.getByRole('heading', { name: 'Confirm your order with the code' }),
  ).toBeVisible()
  await page.getByLabel('Confirmation code').fill('000000')
  await page.getByRole('button', { name: 'Confirm order' }).click()
  await expect(page.getByRole('alert').filter({ hasText: /not right|expired/ })).toBeVisible()
  // A new code can be asked for; then the countdown starts.
  await expect(page.getByRole('button', { name: /Send a new code/ })).toBeVisible()

  test.skip(
    !TEST_PHONE,
    'E2E_TEST_PHONE is not set. Verify a test recipient first (README: "Add a free test recipient"), then run with E2E_TEST_PHONE=+8801... to test the code step.',
  )
  // The code sent when the order was placed (the resend cooldown is a minute, too long to wait here).
  const first = await whatsappCode(TEST_PHONE as string, seen)
  expect(
    first,
    `no code reached ${TEST_PHONE} in Mailpit: is that phone a verified test recipient?`,
  ).not.toBeNull()
  await page.getByLabel('Confirmation code').fill(first as string)
  await page.getByRole('button', { name: 'Confirm order' }).click()
  await expect(page.getByText('Your order is confirmed')).toBeVisible()
  await expect(page.getByLabel('Confirmation code')).toHaveCount(0)
  expect(errors.filter((e) => !/status of 400/.test(e))).toEqual([])
})

test('a guest order page loads from a cross-origin browser call and survives a reload', async ({
  page,
}) => {
  await addToCart(page, PLENTY)
  await page.goto('/en/checkout')
  await fillCheckout(page)
  const orderCalls: { origin: string | undefined; token: boolean; status: number }[] = []
  page.on('response', async (r) => {
    if (/\/v1\/store\/orders\/[0-9a-f-]{36}$/.test(r.url())) {
      const h = await r.request().allHeaders()
      orderCalls.push({ origin: h.origin, token: Boolean(h['x-order-token']), status: r.status() })
    }
  })
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Order #')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Order #')
  expect(orderCalls.length).toBeGreaterThan(0)
  for (const c of orderCalls) {
    expect(c.token).toBe(true)
    expect(c.status).toBe(200)
    expect(new URL(c.origin ?? '').origin).not.toBe(new URL(API).origin)
  }
  // Another browser (no storage) is told how to track instead.
  const url = page.url()
  const other = await page.context().browser()!.newContext()
  const fresh = await other.newPage()
  await fresh.goto(url)
  await expect(
    fresh.getByRole('heading', { name: /cannot show this order on this device/ }),
  ).toBeVisible()
  await expect(fresh.getByRole('link', { name: 'Track an order' })).toBeVisible()
  await other.close()
  // The invoice downloads with the header (a plain link could not send it).
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Download invoice/ }).click()
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/)
})

test('tracking: number and phone, one answer for any mismatch', async ({ page }) => {
  await addToCart(page, PLENTY)
  await page.goto('/en/checkout')
  await fillCheckout(page)
  await page.getByRole('button', { name: 'Place order' }).click()
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toContainText('Order #')
  const number = /#(\d+)/.exec(await heading.innerText())?.[1] as string

  await page.goto('/en/track')
  await page.getByLabel('Order number').fill(number)
  await page.getByLabel('Phone number').fill('০১৭১২৩৪৫৬৭৮')
  await page.getByRole('button', { name: 'Track order' }).click()
  await expect(page.getByRole('heading', { name: `Order #${number}` })).toBeVisible()
  await page.getByLabel('Phone number').fill('01799999999')
  await page.getByRole('button', { name: 'Track order' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'could not find an order with that number and phone',
  )
  await page.getByLabel('Order number').fill('999999')
  await page.getByLabel('Phone number').fill('01712345678')
  await page.getByRole('button', { name: 'Track order' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'could not find an order with that number and phone',
  )
})

test('online payment on the test gateway, and failing then retrying', async ({ page, errors }) => {
  await addToCart(page, PLENTY)
  await page.goto('/en/checkout')
  await fillCheckout(page)
  await page.getByRole('radio', { name: /Pay online/ }).check()
  // Take the order id from the answer before the page leaves for the gateway.
  const placed = new Promise<string>((resolve) => {
    void page.route('**/v1/store/checkout', async (route) => {
      const response = await route.fetch()
      const body = (await response.json()) as { data: { order: { id: string } } }
      resolve(body.data.order.id)
      await route.fulfill({ response })
    })
  })
  await page.getByRole('button', { name: 'Place order' }).click()
  const orderId = await placed
  // The shopper is sent to the gateway (a plain http page of the API's test provider).
  await page.waitForURL(/\/v1\/test-gateway\/checkout\//)
  await page.getByRole('button', { name: 'Fail' }).click()
  await backToShop(page, orderId)
  await expect(page.getByRole('heading', { name: 'Payment' })).toBeVisible()
  await expect(page.getByText('The payment did not go through.')).toBeVisible()
  expect(page.url()).not.toMatch(/token/i)

  await page.getByRole('button', { name: 'Try paying again' }).click()
  await page.waitForURL(/\/v1\/test-gateway\/checkout\//)
  await page.getByRole('button', { name: 'Pay', exact: true }).click()
  await backToShop(page, orderId)
  await expect(page.getByText('Payment received. Thank you!')).toBeVisible({ timeout: 30_000 })
  expect(errors.filter((e) => !/status of 4\d\d/.test(e))).toEqual([])
})

test('a double click and a cut connection still make exactly one order', async ({ page }) => {
  const requests = checkoutRequests(page)
  await addToCart(page, PLENTY)
  await page.goto('/en/checkout')
  await fillCheckout(page)

  // The first request reaches the API, but the browser never gets the answer.
  let cut = 0
  await page.route('**/v1/store/checkout', async (route) => {
    if (cut === 0) {
      cut++
      await route.fetch() // the API makes the order
      await route.abort('connectionreset') // ...and the answer is lost
    } else {
      await route.continue()
    }
  })
  await page.getByRole('button', { name: 'Place order' }).dblclick()
  await expect(page.getByText(/do not know yet whether your order went through/)).toBeVisible()
  expect(requests).toHaveLength(1)
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page).toHaveURL(/\/en\/order\/[0-9a-f-]{36}$/)
  expect(requests).toHaveLength(2)
  // Same key; the API answered the second one from the order it had already made.
  expect(requests[1]?.key).toBe(requests[0]?.key)
  expect(requests[1]?.replayed).toBe(true)
  expect(requests[1]?.status).toBe(201)

  const heading = page.getByRole('heading', { level: 1 })
  const number = Number(/#(\d+)/.exec(await heading.innerText())?.[1])
  // No second order: the next number does not exist for this phone.
  const next = await page.request.get(
    `${API}/v1/store/orders/track?number=${number + 1}&phone=${encodeURIComponent('+8801712345678')}`,
    { headers: { 'X-Haatbase-Key': process.env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY as string } },
  )
  expect(next.status()).toBe(404)
})

test('mobile: checkout has no horizontal scroll and every target is 44px', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  await addToCart(page, PLENTY)
  expect(await noHorizontalScroll(page)).toBe(true)
  await page.goto('/en/cart')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await noHorizontalScroll(page)).toBe(true)
  await page.goto('/en/checkout')
  await fillCheckout(page)
  expect(await noHorizontalScroll(page)).toBe(true)
  const small = await page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        'main button, main input:not([type=radio]):not([type=checkbox]), main select, main a',
      ),
    ]
      .filter((el) => el.offsetParent !== null && !el.closest('.sr-only'))
      .map((el) => ({
        el: el.tagName + (el.textContent ?? '').slice(0, 20),
        h: el.getBoundingClientRect().height,
      }))
      .filter((x) => x.h > 0 && x.h < 43.5),
  )
  expect(small).toEqual([])
  await page.getByLabel('Phone number').fill('12')
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page.getByLabel('Phone number')).toBeFocused()
  expect(await noHorizontalScroll(page)).toBe(true)
  await page.goto('/bn/track')
  expect(await noHorizontalScroll(page)).toBe(true)
  await context.close()
})

test('shopper pages are not indexable and are not cached', async ({ request }) => {
  for (const path of ['cart', 'checkout', 'track', 'cart/recover']) {
    for (const locale of ['en', 'bn']) {
      const res = await request.get(`/${locale}/${path}`)
      expect(res.status()).toBe(200)
      expect(res.headers()['cache-control']).toContain('no-store')
      expect(res.headers()['x-robots-tag']).toContain('noindex')
      expect(await res.text()).toContain('noindex')
    }
  }
  const robots = await (await request.get('/robots.txt')).text()
  for (const path of ['cart', 'checkout', 'order', 'track'])
    expect(robots).toContain(`Disallow: /en/${path}`)
  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap).not.toMatch(/\/(cart|checkout|order|track|recover)/)
})

test('Bengali product page shows Bengali titles on cards and in the cart', async ({ page }) => {
  // The shop list is cached for a minute: an old copy may show once before the fresh one.
  await expect(async () => {
    await page.goto('/bn/shop')
    await expect(page.getByRole('heading', { level: 3 }).first()).toContainText(/[\u0980-\u09FF]/, {
      timeout: 1000,
    })
  }).toPass({ timeout: 30_000 })
  await page.goto(`/bn/product/${PLENTY}`)
  await page.getByRole('button', { name: 'কার্টে যোগ করুন' }).click()
  await page.getByRole('link', { name: 'কার্ট দেখুন' }).click()
  await expect(page.getByText(/[ঀ-৿]/).first()).toBeVisible()
  await expect(page.locator('main').getByText('৳').first()).toBeVisible()
})
