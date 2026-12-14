import { defineConfig, devices } from '@playwright/test'
import { E2E_WEBHOOK_SECRET } from './e2e/webhook-secret'

/**
 * End-to-end tests run against a production build and the REAL local Haatbase
 * API. They need `.env.local` with a publishable key and the API running (see
 * e2e/global-setup.ts, which says so when either is missing). Not part of `pnpm test`.
 */
const PORT = Number(process.env.E2E_PORT ?? 3101)
const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: { baseURL: BASE_URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm build && pnpm exec next start --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 240_000,
    // Canonical links and the sitemap use this, so they match the test server.
    env: {
      NEXT_PUBLIC_SITE_URL: BASE_URL,
      // A fixed, fake secret for the webhook receiver test. Never one from the API.
      HAATBASE_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET,
    },
  },
})
