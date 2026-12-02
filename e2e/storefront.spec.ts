import { expect, test as base, type Page } from '@playwright/test'

/** Every test fails on a console error or a failed page load. */
const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, provide) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(String(e)))
    await provide(errors)
  },
})

// The seeded rehearsal store (pnpm seed:catalog) has these.
const CATEGORY = 'clay'
const PRODUCT_WITH_VARIANTS = 'nakshi-kantha-throw'

async function noHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
}

test('home, category, product, variant, then Bengali', async ({ page, errors }) => {
  await page.goto('/en')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  // The nav has the category; the home page has one too.
  await page.getByRole('main').getByRole('link', { name: 'Clay', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/en/category/${CATEGORY}$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clay')
  await expect(page.locator('article').first()).toBeVisible()

  await page.goto(`/en/product/${PRODUCT_WITH_VARIANTS}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nakshi kantha throw')
  const price = page.locator('[aria-live=polite]')
  const single = page.getByRole('radio', { name: 'Single' })
  const double = page.getByRole('radio', { name: 'Double' })
  await expect(single).toHaveAttribute('aria-checked', 'true')
  await expect(price.getByText('৳3,200', { exact: true })).toBeVisible()
  await double.click()
  await expect(double).toHaveAttribute('aria-checked', 'true')
  await expect(price.getByText('৳4,800', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/variant=/)

  // The choice survives a reload (it is in the URL).
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Double' })).toHaveAttribute('aria-checked', 'true')

  // Switching language keeps the page and the choice.
  await page.getByRole('link', { name: /বাংলা/ }).first().click()
  await expect(page).toHaveURL(/\/bn\/product\/nakshi-kantha-throw\?variant=/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('নকশি কাঁথা থ্রো')
  const priceBn = page.locator('[aria-live=polite]')
  await expect(priceBn.getByText('৳৪,৮০০', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('search finds a product and a category, and an empty search says so', async ({
  page,
  errors,
}) => {
  await page.goto('/en')
  await page.getByRole('search').first().getByRole('searchbox').fill('kantha')
  await page.getByRole('search').first().getByRole('button').click()
  await expect(page).toHaveURL(/\/en\/search\?q=kantha/)
  await expect(page.locator('article').first()).toBeVisible()
  await page.goto('/en/search?q=zzzzqqqq')
  await expect(page.getByText('Nothing matched')).toBeVisible()
  expect(errors).toEqual([])
})

test('shop filters live in the URL and work without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/en/shop')
  await page.getByText('Filter and sort').click()
  await page.getByLabel('Sort by').selectOption('price_asc')
  await page.getByLabel('In stock only').check()
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page).toHaveURL(
    /\/en\/shop\?.*sort=price_asc.*stock=1|\/en\/shop\?.*stock=1.*sort=price_asc/,
  )
  await expect(page.locator('article').first()).toBeVisible()
  // Junk in the URL is ignored, not a crash.
  const response = await page.goto('/en/shop?min=abc&sort=DROP&cursor=%3Cx%3E&category=../..')
  expect(response?.status()).toBe(200)
  await context.close()
})

test('missing things are real 404s', async ({ request }) => {
  for (const path of [
    '/en/product/does-not-exist',
    '/en/category/does-not-exist',
    '/en/collection/does-not-exist',
    '/en/pages/does-not-exist',
    '/en/policies/does-not-exist',
    '/en/no-such-page',
  ]) {
    expect((await request.get(path)).status(), path).toBe(404)
  }
})

test('the server HTML has the canonical link and structured data', async ({ request }) => {
  const html = await (await request.get(`/en/product/${PRODUCT_WITH_VARIANTS}?variant=x`)).text()
  expect(html).toContain(
    `rel="canonical" href="http://localhost:${process.env.E2E_PORT ?? 3101}/en/product/${PRODUCT_WITH_VARIANTS}"`,
  )
  expect(html).toContain('hrefLang="x-default"')
  expect(html).toContain('"@type":"Product"')
  expect(html).toContain('"@type":"BreadcrumbList"')
  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.status()).toBe(200)
  expect(await sitemap.text()).toContain(`/bn/product/${PRODUCT_WITH_VARIANTS}`)
})

test.describe('360 px phone', () => {
  test.use({ viewport: { width: 360, height: 740 } })
  for (const path of [
    '/en',
    '/bn',
    `/en/category/${CATEGORY}`,
    `/en/product/${PRODUCT_WITH_VARIANTS}`,
    '/bn/product/nakshi-kantha-throw',
    '/en/search?q=pot',
    '/en/contact',
    '/en/policies/returns',
  ]) {
    test(`no horizontal scroll on ${path}`, async ({ page, errors }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await noHorizontalScroll(page)).toBe(true)
      expect(errors).toEqual([])
    })
  }

  test('the mobile menu opens, lists categories and closes with Escape', async ({ page }) => {
    await page.goto('/en')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await expect(page.getByRole('link', { name: 'Pots and planters' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('link', { name: 'Pots and planters' })).toBeHidden()
  })
})
