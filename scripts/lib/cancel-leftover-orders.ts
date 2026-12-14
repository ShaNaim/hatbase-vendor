/**
 * The e2e suite places cash-on-delivery orders that keep their stock reserved until they are
 * cancelled. After a run, every order created since the run began that is still `pending` or
 * `confirmed` is cancelled through the staff handler. Orders a test moved on (shipped, delivered,
 * cancelled, returned) are left alone. A failure is logged and never thrown.
 */
export type StaffCalls = {
  get: (path: string) => Promise<{ status: number; body: unknown }>
  post: (path: string, body: unknown) => Promise<{ status: number; body: unknown }>
}

type OrderPage = {
  data?: { id: string; number?: number }[]
  pageInfo?: { nextCursor: string | null; hasMore: boolean }
}

const STILL_OPEN = ['pending', 'confirmed'] as const
const MAX_PAGES = 20
/**
 * The API limits each staff member to a number of calls per minute (the plan's
 * `api.rate_limit_per_minute`), and a whole e2e run can use it up just before the teardown.
 * A 429 is waited out and tried again, a few times.
 */
const RETRIES_ON_429 = 3
const WAIT_ON_429_MS = 20_000

async function patiently(
  call: () => Promise<{ status: number; body: unknown }>,
  wait: (ms: number) => Promise<void>,
): Promise<{ status: number; body: unknown }> {
  let res = await call()
  for (let i = 0; i < RETRIES_ON_429 && res.status === 429; i++) {
    await wait(WAIT_ON_429_MS)
    res = await call()
  }
  return res
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export async function cancelLeftoverOrders(
  api: StaffCalls,
  startedAt: string,
  log: (line: string) => void = console.warn,
  wait: (ms: number) => Promise<void> = sleep,
): Promise<{ found: number; cancelled: string[]; failed: string[] }> {
  const result = { found: 0, cancelled: [] as string[], failed: [] as string[] }
  const ids = new Map<string, string>()
  try {
    for (const status of STILL_OPEN) {
      let cursor = ''
      for (let i = 0; i < MAX_PAGES; i++) {
        const qs = new URLSearchParams({ status, createdFrom: startedAt, limit: '100' })
        if (cursor) qs.set('cursor', cursor)
        const res = await patiently(() => api.get(`orders?${qs}`), wait)
        if (res.status !== 200) {
          log(
            `e2e teardown: could not list ${status} orders (${res.status}); nothing cancelled for them.`,
          )
          break
        }
        const page = res.body as OrderPage
        for (const o of page.data ?? []) ids.set(o.id, `#${o.number ?? o.id}`)
        if (!page.pageInfo?.hasMore || !page.pageInfo.nextCursor) break
        cursor = page.pageInfo.nextCursor
      }
    }
  } catch (error) {
    log(`e2e teardown: listing orders failed: ${String(error)}`)
  }
  result.found = ids.size
  for (const [id, label] of ids) {
    try {
      const res = await patiently(
        () =>
          api.post(`orders/${id}/transition`, {
            to: 'cancelled',
            note: 'Cancelled by the e2e teardown to release its stock.',
          }),
        wait,
      )
      if (res.status === 200) result.cancelled.push(id)
      else {
        result.failed.push(id)
        log(`e2e teardown: order ${label} was not cancelled (${res.status}).`)
      }
    } catch (error) {
      result.failed.push(id)
      log(`e2e teardown: order ${label} was not cancelled: ${String(error)}`)
    }
  }
  if (result.found > 0)
    log(`e2e teardown: ${result.cancelled.length} of ${result.found} leftover orders cancelled.`)
  return result
}
