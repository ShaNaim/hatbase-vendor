import { vi } from 'vitest'

/**
 * The mocked `next/navigation` router, in a file that imports nothing from the app. The mock
 * factory loads this, so it must not (indirectly) import `next/navigation` itself: that cycle
 * makes some modules bind the real one, depending on which test file imports what first.
 */
export const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }

export const navigationMock = () => ({
  useRouter: () => router,
  usePathname: () => '/admin/products',
  useSearchParams: () => new URLSearchParams(),
})
