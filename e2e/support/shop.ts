import { expect, type Page } from '@playwright/test'

/** True when the page does not scroll sideways. */
export const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

/** Opens a product page in English and adds `quantity` of it to the cart. */
export async function addToCart(page: Page, slug: string, quantity = 1) {
  await page.goto(`/en/product/${slug}`)
  if (quantity > 1) {
    await page.getByRole('textbox', { name: 'Quantity' }).fill(String(quantity))
  }
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'to your cart' })).toBeVisible()
}

/** Fills the checkout form with a Dhaka address; standard delivery must be preselected. */
export async function fillCheckout(page: Page, phone = '01712345678') {
  await page.getByLabel('Phone number').fill(phone)
  await page.getByLabel('Full name').fill('Rahim Uddin')
  await page.getByLabel('Address', { exact: true }).fill('House 12, Road 3, Dhanmondi')
  await page.getByLabel('District').selectOption('Dhaka')
  await expect(page.getByRole('radio', { name: /Standard delivery/ })).toBeChecked()
}
