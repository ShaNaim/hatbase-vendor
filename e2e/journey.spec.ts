import { existsSync } from 'node:fs'
import { expect, test, devices, type BrowserContext, type Page } from '@playwright/test'
import { seenMessages, whatsappCode, whatsappMailbox } from './support/mailpit'
import { fillCheckout } from './support/shop'

/**
 * The whole story in one serial run, against the REAL local API and its worker:
 *
 *   1. A shopper on a phone browses, adds a product to the cart, pays cash on delivery and
 *      confirms the order with the code sent on WhatsApp.
 *   2. Staff find that order, confirm it, add a shipment and see it Shipped.
 *   3. The shopper tracks the order and sees it shipped.
 *
 * Needs E2E_TEST_PHONE (a verified test recipient; its WhatsApp messages land in Mailpit) and the
 * staff sign-in (E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD; global setup of the staff specs saves
 * e2e/.auth/staff.json). A shipped order keeps its stock for good, so the product is one with
 * plenty of stock, and the run is skipped when it is sold out. It makes one cart (the API allows
 * 30 per IP per 10 minutes), so do not run it in a loop.
 */
const TEST_PHONE = process.env.E2E_TEST_PHONE
const STAFF = 'e2e/.auth/staff.json'
const KEY = process.env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY as string
const API = (process.env.NEXT_PUBLIC_HAATBASE_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  '',
)
// A simple product the seed gives plenty of stock (the other specs use it too).
const PRODUCT = 'diya-set-of-6'
const BUYER = `Journey Buyer ${Date.now().toString(36)}`

test.describe('the journey: shop, order on a phone, staff ship it', () => {
  test.describe.configure({ mode: 'serial' })

  let shopperContext: BrowserContext
  let staffContext: BrowserContext
  let shopper: Page
  let staff: Page
  let orderNumber = ''
  let orderUrl = ''

  test.beforeAll(async ({ browser, baseURL, request }) => {
    test.skip(
      !TEST_PHONE,
      'E2E_TEST_PHONE is not set. Verify a test recipient first (README: "Add a free test recipient"), then set it in .env.local.',
    )
    test.skip(
      !existsSync(STAFF),
      'No saved staff session (e2e/.auth/staff.json). Run the staff specs first (admin.spec.ts signs in and saves it); they need E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD.',
    )
    const res = await request.get(`${API}/v1/store/products/${PRODUCT}`, {
      headers: { 'X-Haatbase-Key': KEY },
    })
    const body = (await res.json()) as { data?: { inStock?: boolean } }
    test.skip(
      body.data?.inStock !== true,
      `${PRODUCT} is out of stock and a shipped order would use stock for good. Restock it in the store admin first.`,
    )
    // A phone: Pixel 7 screen, touch, Chromium (the project's browser).
    const { defaultBrowserType: _ignored, ...phone } = devices['Pixel 7']
    shopperContext = await browser.newContext({ ...phone, baseURL })
    staffContext = await browser.newContext({ baseURL, storageState: STAFF })
    shopper = await shopperContext.newPage()
    staff = await staffContext.newPage()
  })

  test.afterAll(async () => {
    await shopperContext?.close()
    await staffContext?.close()
  })

  test('the shopper browses, adds to the cart and places a cash-on-delivery order', async () => {
    await shopper.goto('/en')
    await expect(shopper.getByRole('heading', { level: 1 })).toBeVisible()
    await shopper.getByRole('main').getByRole('link', { name: /Shop/ }).first().click()
    await expect(shopper).toHaveURL(/\/en\/shop/)

    await shopper.locator(`a[href="/en/product/${PRODUCT}"]`).first().click()
    await expect(shopper).toHaveURL(new RegExp(`/en/product/${PRODUCT}$`))
    await shopper.getByRole('button', { name: 'Add to cart' }).click()
    await expect(shopper.getByRole('status').filter({ hasText: 'to your cart' })).toBeVisible()

    await shopper.getByRole('link', { name: 'View cart' }).click()
    await expect(shopper).toHaveURL(/\/en\/cart$/)
    await shopper.getByRole('link', { name: 'Check out' }).click()
    await expect(shopper).toHaveURL(/\/en\/checkout$/)

    await fillCheckout(shopper, TEST_PHONE as string)
    await shopper.getByLabel('Full name').fill(BUYER)
    await shopper.getByRole('radio', { name: /Cash on delivery/ }).check()
    // Messages already there hold codes for earlier orders.
    const seen = await seenMessages(whatsappMailbox(TEST_PHONE as string))
    await shopper.getByRole('button', { name: 'Place order' }).click()

    await expect(shopper).toHaveURL(/\/en\/order\/[0-9a-f-]{36}$/)
    orderUrl = new URL(shopper.url()).pathname
    const heading = shopper.getByRole('heading', { level: 1 })
    await expect(heading).toContainText('Order #')
    orderNumber = /#(\d+)/.exec(await heading.innerText())?.[1] ?? ''
    expect(orderNumber).not.toBe('')

    await expect(
      shopper.getByRole('heading', { name: 'Confirm your order with the code' }),
    ).toBeVisible()
    const code = await whatsappCode(TEST_PHONE as string, seen)
    expect(code, `no code reached ${TEST_PHONE} in Mailpit`).not.toBeNull()
    await shopper.getByLabel('Confirmation code').fill(code as string)
    await shopper.getByRole('button', { name: 'Confirm order' }).click()
    await expect(shopper.getByText('Your order is confirmed')).toBeVisible()
    await expect(shopper.getByRole('heading', { level: 1 })).toContainText(`#${orderNumber}`)
  })

  test('staff find the order, confirm it and add a shipment', async () => {
    await staff.goto('/admin/orders')
    await expect(staff).not.toHaveURL(/\/admin\/login/)
    await staff.getByLabel('Search').fill(BUYER)
    const row = staff.getByTestId('order-row').filter({ hasText: BUYER })
    await expect(row).toHaveCount(1)
    await row.getByRole('link', { name: `Order #${orderNumber}` }).click()
    await staff.waitForURL(/\/admin\/orders\/[0-9a-f-]{36}$/)
    await expect(
      staff.getByRole('heading', { name: `Order #${orderNumber}`, level: 1 }),
    ).toBeVisible()

    // The customer's code already confirmed it; otherwise staff confirm it by hand.
    const status = staff.getByRole('region', { name: 'Status' })
    const byHand = status.getByRole('button', { name: 'Confirm by hand' })
    if (await byHand.isVisible()) {
      await byHand.click()
      await expect(staff.getByText('Order confirmed.')).toBeVisible()
    }

    await staff.getByRole('button', { name: 'Add shipment' }).click()
    const dialog = staff.getByRole('dialog')
    await dialog.getByLabel(/^Courier/).fill('Journey Courier')
    await dialog.getByLabel('Tracking number').fill(`JOURNEY-${orderNumber}`)
    await dialog.getByRole('button', { name: 'Add shipment' }).click()
    await expect(staff.getByText('Shipment added.')).toBeVisible()
    await expect(staff.getByTestId('shipment')).toContainText('In transit')
    // The shipment took the order through processing to shipped.
    await expect(
      staff.getByRole('main').getByText('Shipped', { exact: true }).first(),
    ).toBeVisible()
    await staff.reload()
    await expect(
      staff.getByRole('main').getByText('Shipped', { exact: true }).first(),
    ).toBeVisible()
  })

  test('the shopper sees the order shipped', async () => {
    await shopper.goto(orderUrl)
    await expect(shopper.getByText('Shipped', { exact: true }).first()).toBeVisible()
    await expect(shopper.getByText(`JOURNEY-${orderNumber}`).first()).toBeVisible()

    // Anyone with the number and phone can track it too.
    await shopper.goto('/en/track')
    await shopper.getByLabel('Order number').fill(orderNumber)
    await shopper.getByLabel('Phone number').fill(TEST_PHONE as string)
    await shopper.getByRole('button', { name: 'Track order' }).click()
    await expect(shopper.getByRole('heading', { name: `Order #${orderNumber}` })).toBeVisible()
    await expect(shopper.getByText('Shipped', { exact: true }).first()).toBeVisible()
  })
})
