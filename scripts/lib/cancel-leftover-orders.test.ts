import { describe, expect, it, vi } from 'vitest'
import { cancelLeftoverOrders, type StaffCalls } from './cancel-leftover-orders'

const page = (ids: string[], more?: string) => ({
  status: 200,
  body: {
    data: ids.map((id) => ({ id })),
    pageInfo: { nextCursor: more ?? null, hasMore: !!more },
  },
})

function fake(over: Partial<StaffCalls> = {}) {
  const posts: { path: string; body: unknown }[] = []
  const gets: string[] = []
  const api: StaffCalls = {
    get: async (path) => {
      gets.push(path)
      const q = new URLSearchParams(path.split('?')[1])
      if (q.get('status') === 'pending')
        return q.get('cursor') ? page(['p3']) : page(['p1', 'p2'], 'next')
      return page(['c1'])
    },
    post: async (path, body) => {
      posts.push({ path, body })
      return { status: 200, body: {} }
    },
    ...over,
  }
  return { api, posts, gets }
}

describe('cancelLeftoverOrders', () => {
  it('lists only pending and confirmed orders since the start, across pages, and cancels each', async () => {
    const { api, posts, gets } = fake()
    const log = vi.fn()
    const r = await cancelLeftoverOrders(api, '2026-12-09T10:00:00.000Z', log)
    expect(gets.every((g) => g.includes('createdFrom=2026-12-09T10%3A00%3A00.000Z'))).toBe(true)
    expect(gets.map((g) => new URLSearchParams(g.split('?')[1]).get('status'))).toEqual([
      'pending',
      'pending',
      'confirmed',
    ])
    expect(posts.map((p) => p.path)).toEqual([
      'orders/p1/transition',
      'orders/p2/transition',
      'orders/p3/transition',
      'orders/c1/transition',
    ])
    expect(posts.every((p) => (p.body as { to: string }).to === 'cancelled')).toBe(true)
    expect(r).toMatchObject({ found: 4, failed: [] })
  })

  it('logs a failed cancel, carries on, and never throws', async () => {
    const log = vi.fn()
    const { api } = fake({
      post: async (path) => {
        if (path.includes('p1')) return { status: 409, body: {} }
        if (path.includes('p2')) throw new Error('boom')
        return { status: 200, body: {} }
      },
    })
    const r = await cancelLeftoverOrders(api, 'x', log)
    expect(r.failed).toEqual(['p1', 'p2'])
    expect(r.cancelled).toEqual(['p3', 'c1'])
    expect(log).toHaveBeenCalledWith(expect.stringContaining('409'))
  })

  it('logs and cancels nothing when the session cannot list orders', async () => {
    const log = vi.fn()
    const post = vi.fn()
    const r = await cancelLeftoverOrders(
      { get: async () => ({ status: 401, body: {} }), post },
      'x',
      log,
    )
    expect(r.found).toBe(0)
    expect(post).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalled()
  })

  it('survives a list call that throws', async () => {
    const log = vi.fn()
    const r = await cancelLeftoverOrders(
      {
        get: async () => {
          throw new Error('down')
        },
        post: vi.fn(),
      },
      'x',
      log,
    )
    expect(r.found).toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('down'))
  })

  it('waits out a 429 and tries again, and gives up after a few tries', async () => {
    let calls = 0
    const { api } = fake({
      get: async (path) =>
        new URLSearchParams(path.split('?')[1]).get('status') === 'pending'
          ? page(['p1', 'p2'])
          : page([]),
      post: async (path) => {
        calls++
        if (path.includes('p1'))
          return calls < 3 ? { status: 429, body: {} } : { status: 200, body: {} }
        return { status: 429, body: {} }
      },
    })
    const wait = vi.fn(async () => {})
    const log = vi.fn()
    const r = await cancelLeftoverOrders(api, '2026-12-09T10:00:00.000Z', log, wait)
    expect(r.cancelled).toEqual(['p1'])
    expect(r.failed).toEqual(['p2'])
    // p1: two waits; p2: three waits, then it gives up.
    expect(wait).toHaveBeenCalledTimes(5)
  })
})
