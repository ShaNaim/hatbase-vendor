import { existsSync, readFileSync } from 'node:fs'
import { request } from '@playwright/test'
import { cancelLeftoverOrders } from '../scripts/lib/cancel-leftover-orders'

const AUTH = 'e2e/.auth/staff.json'
export const RUN_START = 'e2e/.auth/run-start.json'

/**
 * Releases the stock the run's orders still hold: each order created since the run began that is
 * still pending or confirmed is cancelled through the staff handler, with the test server's own
 * Origin, using the saved staff session. Without a session there is nothing to do. A failure is
 * logged and never fails the run.
 */
export default async function globalTeardown() {
  try {
    if (!existsSync(AUTH) || !existsSync(RUN_START)) return
    const { startedAt } = JSON.parse(readFileSync(RUN_START, 'utf8')) as { startedAt: string }
    const base = `http://localhost:${Number(process.env.E2E_PORT ?? 3101)}`
    const ctx = await request.newContext({
      baseURL: base,
      storageState: AUTH,
      extraHTTPHeaders: { origin: base },
    })
    const send = async (method: 'get' | 'post', path: string, data?: unknown) => {
      const res = await ctx[method](`/admin/api/${path}`, method === 'post' ? { data } : {})
      const text = await res.text()
      return { status: res.status(), body: text ? JSON.parse(text) : undefined }
    }
    await cancelLeftoverOrders(
      { get: (p) => send('get', p), post: (p, b) => send('post', p, b) },
      startedAt,
    )
    // The handler may have renewed the session: keep the new cookies for the next run.
    await ctx.storageState({ path: AUTH }).catch(() => undefined)
    await ctx.dispose()
  } catch (error) {
    console.warn(`e2e teardown: skipped (${String(error)})`)
  }
}
