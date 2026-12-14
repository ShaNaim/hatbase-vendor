import { expect, request as pwRequest, test as base, type Page } from '@playwright/test'

/**
 * Customer accounts against the REAL local API and its worker, on the rehearsal store.
 *
 * The first test makes one guest cart; the API allows 30 per IP per 10 minutes. Registering is
 * limited to 20 per IP per hour and signing in to 10 per minute (and 5 per 15 minutes per email),
 * so the tests register three accounts in all and give the others a session by setting the
 * cookies the sign-in handler would set (from a register answer), not by signing in again. Accounts and orders stay in
 * the store's test environment. No secret key and no staff password is used or needed.
 *
 * In test mode the API delivers customer emails and WhatsApp codes only to staff and verified
 * test recipients (API_FEEDBACK 40), so a fresh account gets no verification email and no
 * code. The OTP, verify-email and reset tests below therefore run only when E2E_TEST_PHONE
 * (a verified test recipient's phone) or E2E_TEST_EMAIL (a verified test recipient's email)
 * is set, and say so when they are skipped.
 */
const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(String(e)))
    await provide(errors)
  },
})

const API = (process.env.NEXT_PUBLIC_HAATBASE_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  '',
)
const KEY = process.env.NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY as string
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'
const TEST_PHONE = process.env.E2E_TEST_PHONE
const TEST_EMAIL = process.env.E2E_TEST_EMAIL
const PLENTY = 'diya-set-of-6'
const PASSWORD = 'correct horse battery 42'
// The browser logs every 4xx answer (a wrong password on purpose) as a console error.
const real = (errors: string[]) => errors.filter((e) => !/status of 4\d\d/.test(e))

const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

type Registered = { email: string; accessToken: string; refreshToken: string }

async function createAccountViaApi(email: string, name = 'Karim Hossain'): Promise<Registered> {
  const api = await pwRequest.newContext({ extraHTTPHeaders: { 'X-Haatbase-Key': KEY } })
  const res = await api.post(`${API}/v1/store/auth/register`, {
    data: { email, password: PASSWORD, name },
  })
  expect(res.status(), await res.text()).toBe(201)
  const body = (await res.json()) as { accessToken: string; refreshToken: string }
  await api.dispose()
  return { email, accessToken: body.accessToken, refreshToken: body.refreshToken }
}

/** The cookies the sign-in handler would set, for a session made with a register call. */
async function giveSession(page: Page, who: Registered, name = 'Karim') {
  const base = { domain: 'localhost', path: '/', sameSite: 'Lax' as const }
  await page.context().addCookies([
    { ...base, name: 'hb_c_at', value: who.accessToken, httpOnly: true },
    { ...base, name: 'hb_c_rt', value: who.refreshToken, httpOnly: true },
    { ...base, name: 'hb_c_hint', value: name, httpOnly: false },
  ])
}

let shared: Registered
test.beforeAll(async () => {
  shared = await createAccountViaApi(`shopper-${unique()}@example.test`)
})

async function signIn(page: Page, email: string, next?: string) {
  await page.goto(`/en/account/login${next ? `?next=${encodeURIComponent(next)}` : ''}`)
  await page.getByLabel('Email or phone number').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click()
}

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function fillAddress(
  page: Page,
  v: { label: string; name: string; line1: string; district: string; phone?: string },
) {
  await page.getByLabel('Label').fill(v.label)
  await page.getByLabel('Full name').fill(v.name)
  await page.getByLabel('Phone number').fill(v.phone ?? '01712345678')
  await page.getByLabel('Address', { exact: true }).fill(v.line1)
  await page.getByLabel('District').selectOption(v.district)
}

test('register with a cart, check out signed in, see the order, manage addresses and the wishlist, sign out and in', async ({
  page,
  errors,
}) => {
  const email = `shopper-${unique()}@example.test`
  const apiCalls: { url: string; headers: Record<string, string> }[] = []
  page.on('request', (r) => {
    if (r.url().startsWith(API)) apiCalls.push({ url: r.url(), headers: r.headers() })
  })

  // A guest puts something in the cart...
  await page.goto(`/en/product/${PLENTY}`)
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'to your cart' })).toBeVisible()
  const guestToken = await page.evaluate(
    () => Object.entries(localStorage).find(([k]) => k.startsWith('haatbase.cart.'))?.[1],
  )
  expect(guestToken).toBeTruthy()

  // ...then registers. The item is merged into the account's cart and the guest token is dropped.
  await page.goto('/en/account/register')
  await page.getByLabel('Full name').fill('Rahim Uddin')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/en\/account$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello, Rahim Uddin')
  await expect(page.getByRole('heading', { name: 'Please verify your email' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Cart, 1 item/ })).toBeVisible()
  apiCalls.length = 0 // from here on the browser must not call the API for anything of the shopper's

  // Tokens are in httpOnly cookies only. Scripts see a hint with a first name and nothing else.
  const cookies = await page.context().cookies()
  const byName = (n: string) => cookies.find((c) => c.name === n)
  expect(byName('hb_c_at')).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' })
  expect(byName('hb_c_rt')).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' })
  expect(byName('hb_c_hint')).toMatchObject({ httpOnly: false, value: 'Rahim' })
  const visible = await page.evaluate(() => ({
    cookie: document.cookie,
    local: JSON.stringify({ ...localStorage }),
    session: JSON.stringify({ ...sessionStorage }),
  }))
  for (const text of Object.values(visible)) {
    expect(text).not.toContain(byName('hb_c_at')?.value)
    expect(text).not.toContain(byName('hb_c_rt')?.value)
    expect(text).not.toContain(guestToken)
  }
  expect(visible.local).not.toContain('haatbase.cart.')

  // The header knows who is signed in.
  await expect(page.getByRole('link', { name: /signed in as Rahim/ })).toBeVisible()

  // Addresses: add, edit, add a second as the default, change the default.
  await page.getByRole('link', { name: 'Addresses' }).click()
  await expect(page.getByText('You have no saved addresses yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Add an address' }).click()
  await fillAddress(page, {
    label: 'Home',
    name: 'Rahim Uddin',
    line1: 'House 12, Road 3, Dhanmondi',
    district: 'Dhaka',
  })
  await page.getByRole('button', { name: 'Save' }).click()
  const home = page.getByRole('listitem').filter({ hasText: 'Home' })
  await expect(home).toContainText('Default') // the first address becomes the default
  await home.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Address', { exact: true }).fill('House 14, Road 3, Dhanmondi')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(home).toContainText('House 14')
  await page.getByRole('button', { name: 'Add an address' }).click()
  await fillAddress(page, {
    label: 'Office',
    name: 'Rahim Uddin',
    line1: 'Level 4, Gulshan Avenue',
    district: 'Dhaka',
    phone: '01812345678',
  })
  await page.getByRole('button', { name: 'Save' }).click()
  const office = page.getByRole('listitem').filter({ hasText: 'Office' })
  await expect(office).toBeVisible()
  await expect(office).not.toContainText('Default')
  await office.getByRole('button', { name: 'Make default' }).click()
  await expect(office).toContainText('Default')
  await expect(home).not.toContainText('Default')

  // Checkout signed in: the default address is chosen, contact is filled in, cart goes through the proxy.
  await page.goto('/en/checkout')
  await expect(page.getByRole('radio', { name: /Office/ })).toBeChecked()
  await expect(page.getByLabel('Phone number')).toHaveValue('+8801812345678')
  await expect(page.getByLabel('Email')).toHaveValue(email)
  await expect(page.getByRole('radio', { name: /Standard delivery/ })).toBeChecked()
  const checkoutCalls: { url: string; key: string | undefined; cartToken: string | undefined }[] =
    []
  page.on('request', (r) => {
    if (r.url().includes('/checkout') && r.method() === 'POST')
      checkoutCalls.push({
        url: r.url(),
        key: r.headers()['idempotency-key'],
        cartToken: r.headers()['x-cart-token'],
      })
  })
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page).toHaveURL(/\/en\/order\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Order #')
  const orderUrl = page.url()
  expect(checkoutCalls).toHaveLength(1)
  expect(new URL(checkoutCalls[0]?.url ?? '').origin).toBe(new URL(page.url()).origin)
  expect(checkoutCalls[0]?.key).toBeTruthy()
  expect(checkoutCalls[0]?.cartToken).toBeUndefined()
  // No order token is kept for a signed-in shopper, and the browser never called the API for the cart or order.
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith('haatbase.orders.')),
    ),
  ).toEqual([])
  expect(
    apiCalls.filter((c) => /\/v1\/store\/(cart|checkout|orders\/[0-9a-f-]{36}|me)/.test(c.url)),
  ).toEqual([])
  expect(apiCalls.filter((c) => c.headers['authorization'])).toEqual([])
  // After the order the cart is empty again.
  await expect(page.getByRole('link', { name: /^Cart$/ })).toBeVisible()

  // The order is in My orders, and its page opens from there (with the invoice).
  await page.goto('/en/account/orders')
  await expect(page.getByRole('listitem').filter({ hasText: /Order #\d+/ })).toHaveCount(1)
  await page.getByRole('link', { name: /View order/ }).click()
  await expect(page).toHaveURL(/\/en\/account\/orders\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Order #')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Download invoice/ }).click()
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/)
  // The plain order link opens too, with the session.
  await page.goto(orderUrl)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Order #')

  // Wishlist: a heart on the product page and on its card.
  await page.goto(`/en/product/${PLENTY}`)
  const heart = page.getByRole('button', { name: /to your wishlist|from your wishlist/ }).first()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/store/me/wishlist') && r.request().method() === 'POST',
  )
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  expect((await saved).status()).toBe(201)
  await page.goto('/en/account/wishlist')
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(
    page.getByRole('article').getByRole('button', { name: /Remove .* from your wishlist/ }),
  ).toBeVisible()
  const removed = page.waitForResponse(
    (r) =>
      /\/api\/store\/me\/wishlist\/[0-9a-f-]{36}$/.test(r.url()) &&
      r.request().method() === 'DELETE',
  )
  await page
    .getByRole('article')
    .getByRole('button', { name: /Remove .* from your wishlist/ })
    .click()
  expect((await removed).status()).toBe(204)
  await page.reload()
  await expect(page.getByText('Nothing on your wishlist yet')).toBeVisible()

  // Sign out: the account is closed, the cookies are gone, the cart is a fresh guest cart.
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/en$/)
  const after = await page.context().cookies()
  expect(after.find((c) => c.name === 'hb_c_at')).toBeUndefined()
  expect(after.find((c) => c.name === 'hb_c_rt')).toBeUndefined()
  expect(after.find((c) => c.name === 'hb_c_hint')).toBeUndefined()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await page.goto('/en/account/orders')
  await expect(page).toHaveURL(/\/en\/account\/login\?next=%2Faccount%2Forders$/)

  // Sign in again: back to where the shopper was going.
  await page.getByLabel('Email or phone number').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click()
  await expect(page).toHaveURL(/\/en\/account\/orders$/)
  await expect(page.getByRole('listitem').filter({ hasText: /Order #\d+/ })).toHaveCount(1)
  expect(real(errors)).toEqual([])
})

test('a wrong password is explained, next cannot leave the site, and signed-out pages go to sign-in', async ({
  page,
  errors,
}) => {
  const email = `shopper-${unique()}@example.test`
  await createAccountViaApi(email)

  for (const path of ['account', 'account/addresses', 'account/orders', 'account/wishlist']) {
    await page.goto(`/en/${path}`)
    await expect(page).toHaveURL(
      new RegExp(`/en/account/login\\?next=%2F${path.replace('/', '%2F')}$`),
    )
  }

  await page.goto('/en/account/login?next=https%3A%2F%2Fevil.example%2F')
  await page.getByLabel('Email or phone number').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('not the password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click()
  await expect(page.getByRole('alert').filter({ hasText: 'not right' })).toBeVisible()

  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click()
  await expect(page).toHaveURL(/\/en\/account$/)

  // A signed-in shopper has no business on the sign-in page.
  await page.goto('/en/account/login')
  await expect(page).toHaveURL(/\/en\/account$/)

  // Editing the profile, with the email change needing the password.
  await page.getByLabel('Full name').fill('Karim H.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Full name')).toHaveValue('Karim H.')
  await page.getByLabel('Email', { exact: true }).fill(`new-${email}`)
  await page.getByLabel('Current password').fill('wrong one')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByRole('alert').filter({ hasText: 'current password is not right' }),
  ).toBeVisible()
  await page.getByLabel('Current password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(/new verification email/)).toBeVisible()

  // The session ending in another place sends this tab to sign-in, not to a broken page.
  await page.context().clearCookies({ name: 'hb_c_rt' })
  await page.context().clearCookies({ name: 'hb_c_at' })
  await page.goto('/en/account/addresses')
  await expect(page).toHaveURL(/\/en\/account\/login\?next=%2Faccount%2Faddresses$/)
  expect(real(errors)).toEqual([])
})

test('a session whose refresh token was revoked is cleared and sent to sign-in', async ({
  page,
  context,
}) => {
  await giveSession(page, shared)
  await page.goto('/en/account')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, Karim')
  // The browser still has its cookies, but the API no longer knows the session (here: the access
  // cookie is gone and the refresh cookie holds garbage the API refuses).
  const cookies = await context.cookies()
  const rt = cookies.find((c) => c.name === 'hb_c_rt')
  expect(rt).toBeTruthy()
  await context.clearCookies({ name: 'hb_c_at' })
  await context.addCookies([
    { ...(rt as NonNullable<typeof rt>), value: 'not-a-real-refresh-token' },
  ])
  await page.goto('/en/account/orders')
  await expect(page).toHaveURL(/\/en\/account\/login\?next=%2Faccount%2Forders$/)
  const left = await context.cookies()
  expect(left.find((c) => c.name === 'hb_c_rt')).toBeUndefined()
  expect(left.find((c) => c.name === 'hb_c_hint')).toBeUndefined()
})

test('the proxy refuses anything not on its list and writes need this site as the origin', async ({
  page,
  request,
}) => {
  await giveSession(page, shared)
  const get = (path: string) => page.request.get(path)
  expect((await get('/api/store/me')).status()).toBe(200)
  for (const path of [
    '/api/store/products',
    '/api/store/auth/login',
    '/api/store/me/..%2fauth/logout',
    '/api/store/orders/track',
    '/api/store/me/addresses/not-an-id',
  ]) {
    expect((await get(path)).status(), path).toBe(404)
  }
  // A write from another origin, or with none, is refused before anything is sent.
  const foreign = await request.post('/api/store/me/wishlist', {
    headers: { origin: 'https://evil.example' },
    data: { productId: '3f1f6f0e-4d2a-4a6b-9a53-0c1d2e3f4a5b' },
  })
  expect(foreign.status()).toBe(403)
  const none = await page.request.post('/api/account/logout', {
    headers: { origin: 'https://evil.example' },
  })
  expect(none.status()).toBe(403)
  // Without cookies the proxy answers 401.
  expect((await request.get('/api/store/me')).status()).toBe(401)
})

test('account pages are not indexable and are not cached', async ({ request }) => {
  for (const path of [
    'account',
    'account/login',
    'account/register',
    'account/forgot',
    'account/reset',
    'account/verify-email',
  ]) {
    for (const locale of ['en', 'bn']) {
      const res = await request.get(`/${locale}/${path}`)
      expect(res.status(), `${locale}/${path}`).toBe(200)
      expect(res.headers()['cache-control']).toContain('no-store')
      expect(res.headers()['x-robots-tag']).toContain('noindex')
      expect(await res.text()).toContain('noindex')
    }
  }
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toContain('Disallow: /en/account')
  expect(robots).toContain('Disallow: /bn/account')
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/account')
})

test('mobile: sign-in, register and the account pages fit 360px with 44px targets', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  const small = () =>
    page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          'main button, main input:not([type=checkbox]):not([type=radio]):not([type=hidden]), main select, main a',
        ),
      ]
        .filter((el) => el.offsetParent !== null && !el.closest('.sr-only'))
        .map((el) => ({
          el: el.tagName + (el.textContent ?? '').slice(0, 20),
          h: el.getBoundingClientRect().height,
        }))
        .filter((x) => x.h > 0 && x.h < 43.5),
    )
  for (const path of ['/bn/account/login', '/en/account/register', '/en/account/forgot']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await noHorizontalScroll(page), path).toBe(true)
    expect(await small(), path).toEqual([])
  }
  await giveSession(page, shared)
  for (const path of [
    '/en/account',
    '/en/account/addresses',
    '/en/account/orders',
    '/bn/account/wishlist',
  ]) {
    await page.goto(path)
    await expect(page.getByRole('main')).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(await noHorizontalScroll(page), path).toBe(true)
    expect(await small(), path).toEqual([])
  }
  await context.close()
})

test('a signed-out shopper sent to sign-in from a heart comes back to the product', async ({
  page,
}) => {
  await page.goto(`/en/product/${PLENTY}`)
  await page
    .getByRole('button', { name: /Sign in to save/ })
    .first()
    .click()
  await expect(page).toHaveURL(new RegExp(`/en/account/login\\?next=%2Fproduct%2F${PLENTY}$`))
})

// ---- needs a verified test recipient (API_FEEDBACK 40) ------------------------------------

/** Ids of the messages to `address` that are already in Mailpit, so a new code can be told apart. */
async function seenMessages(address: string): Promise<Set<string>> {
  const found = (await (
    await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}&limit=50`)
  ).json()) as { messages?: { ID: string }[] }
  return new Set((found.messages ?? []).map((m) => m.ID))
}

/**
 * The first code found in a message to `address`, newest first. Messages whose id is in `used`
 * are skipped, and the id of the message a code comes from is added to it, so a second call
 * waits for a NEWER message instead of reading the first one again.
 */
async function mailTo(
  address: string,
  pattern: RegExp,
  used: Set<string> = new Set(),
): Promise<string | null> {
  for (let i = 0; i < 30; i++) {
    const found = (await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}&limit=10`)
    ).json()) as { messages?: { ID: string }[] }
    for (const { ID } of found.messages ?? []) {
      if (used.has(ID)) continue
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${ID}`)).json()) as {
        Text: string
      }
      const hit = pattern.exec(msg.Text)?.[1]
      if (hit) {
        used.add(ID)
        return hit
      }
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  return null
}

test('sign in with a code on WhatsApp', async ({ page }) => {
  test.skip(
    !TEST_PHONE,
    'E2E_TEST_PHONE is not set. In test mode the API sends WhatsApp codes only to verified test recipients (API_FEEDBACK 40); verify one first, then run with E2E_TEST_PHONE=+8801....',
  )
  await page.goto('/en/account/login')
  await page.getByRole('tab', { name: 'Code on WhatsApp' }).click()
  await page.getByLabel('Phone number').fill(TEST_PHONE as string)
  const mailbox = `${(TEST_PHONE as string).replace(/\D/g, '')}@whatsapp.devsink.local`
  // Only a message that arrives after this point: an older one holds an earlier code.
  const used = await seenMessages(mailbox)
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await expect(page.getByText(/We sent a code to/)).toBeVisible()
  const code = await mailTo(mailbox, /\b(\d{6})\b/, used)
  expect(code, `no code reached ${TEST_PHONE} in Mailpit`).not.toBeNull()
  await page.getByLabel('Code', { exact: true }).fill(code as string)
  await page.getByLabel('Your name').fill('Code Shopper')
  await page.getByRole('button', { name: 'Sign in with the code' }).click()
  await expect(page).toHaveURL(/\/en\/account$/)
})

test('forgot password, then reset with the code from the email', async ({ page }) => {
  test.skip(
    !TEST_EMAIL,
    'E2E_TEST_EMAIL is not set. In test mode the API emails customers only at verified test recipients (API_FEEDBACK 40); verify an address first, then run with E2E_TEST_EMAIL=you@example.com.',
  )
  const email = TEST_EMAIL as string
  const api = await pwRequest.newContext({ extraHTTPHeaders: { 'X-Haatbase-Key': KEY } })
  // The account may exist from an earlier run (409): either way it is there.
  await api.post(`${API}/v1/store/auth/register`, {
    data: { email, password: PASSWORD, name: 'Reset Shopper' },
  })
  await api.dispose()
  const used = await seenMessages(email)
  await page.goto('/en/account/forgot')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Send the link' }).click()
  await expect(page.getByText(/we have sent it a link/)).toBeVisible()
  // The rehearsal key has no allowed origins, so the email carries a code, not a link (API_FEEDBACK 42).
  const code = await mailTo(email, /Your code:\s*(\S+)/, used)
  expect(code, `no reset email reached ${email} in Mailpit`).not.toBeNull()
  await page.goto('/en/account/reset')
  await page.getByLabel('Code from the email').fill(code as string)
  // The same password again, so the other tests can still sign in: the API allows only 3
  // reset emails per address in 15 minutes, so a second reset to put it back would not fit.
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Your password is changed')).toBeVisible()
})

test('verify the email with the code from the email', async ({ page }) => {
  test.skip(
    !TEST_EMAIL,
    'E2E_TEST_EMAIL is not set. In test mode the API emails customers only at verified test recipients (API_FEEDBACK 40); verify an address first, then run with E2E_TEST_EMAIL=you@example.com.',
  )
  const email = TEST_EMAIL as string
  await signIn(page, email)
  await expect(page).toHaveURL(/\/en\/account$/)
  if (await page.getByRole('heading', { name: 'Please verify your email' }).isHidden()) {
    test.skip(true, `${email} is already verified, so there is nothing to verify.`)
  }
  // The code is in the email sent at registration (reset emails also say "Your code:"). It
  // lasts 24 hours and the API cannot send another (API_FEEDBACK 41), so an older account
  // can no longer be verified this way.
  const found = (await (
    await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email} subject:"Verify your email"`)}&limit=1`,
    )
  ).json()) as { messages?: { ID: string; Created: string }[] }
  const latest = found.messages?.[0]
  expect(latest, `no verification email reached ${email} in Mailpit`).toBeDefined()
  test.skip(
    Date.now() - Date.parse((latest as { Created: string }).Created) > 23 * 60 * 60 * 1000,
    `The verification email to ${email} is more than a day old, so its code has expired, and the API cannot send a new one (API_FEEDBACK 41).`,
  )
  const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${latest?.ID}`)).json()) as {
    Text: string
  }
  const code = /Your code:\s*(\S+)/.exec(msg.Text)?.[1]
  expect(code, `no code in the verification email to ${email}`).toBeDefined()
  await page.getByRole('link', { name: 'Enter the code' }).click()
  await page.getByLabel('Code from the email').fill(code as string)
  await page.getByRole('button', { name: 'Verify email' }).click()
  await expect(page.getByText('Your email is verified')).toBeVisible()
})
