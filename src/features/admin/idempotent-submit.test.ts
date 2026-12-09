import { describe, expect, it, vi } from 'vitest'
import { createAttemptStore } from '@/features/checkout/idempotency'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { createIdempotentSubmitter } from './idempotent-submit'

function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

function setup(send: (key: string, body: { amount: number }) => Promise<string>) {
  let n = 0
  const attempts = createAttemptStore('t', memoryStorage(), Date.now, () => `key-${++n}`)
  const sender = vi.fn(send)
  return { sender, attempts, submitter: createIdempotentSubmitter({ attempts, send: sender }) }
}

const err = (status: number, code = 'X') => new HaatbaseError({ status, code, message: 'm' })

describe('createIdempotentSubmitter', () => {
  it('sends one request for a double click and gives both calls the same answer', async () => {
    let release!: (v: string) => void
    const { submitter, sender } = setup(() => new Promise((r) => (release = r)))
    const a = submitter.submit({ amount: 100 })
    const b = submitter.submit({ amount: 100 })
    release('ok')
    expect(await a).toEqual({ kind: 'done', result: 'ok' })
    expect(await b).toEqual({ kind: 'done', result: 'ok' })
    expect(sender).toHaveBeenCalledTimes(1)
  })

  it('after a reload, re-sends exactly the stored request with its key', async () => {
    const storage = memoryStorage()
    let n = 0
    const attempts = () => createAttemptStore('t', storage, Date.now, () => `key-${++n}`)
    const lost = createIdempotentSubmitter<{ amount: number }, string>({
      attempts: attempts(),
      send: () => Promise.reject(err(0, 'NETWORK_ERROR')),
    })
    expect((await lost.submit({ amount: 500 }, 'order-1')).kind).toBe('uncertain')

    // A new page: a new submitter over the same storage.
    const sender = vi.fn(async () => 'ok')
    const fresh = createIdempotentSubmitter<{ amount: number }, string>({
      attempts: attempts(),
      send: sender,
    })
    expect(fresh.stored()).toEqual({ body: { amount: 500 }, scope: 'order-1' })
    expect(await fresh.resend()).toEqual({ kind: 'done', result: 'ok' })
    expect(sender).toHaveBeenCalledWith('key-1', { amount: 500 })
    expect(fresh.stored()).toBeNull()
    expect(fresh.resend()).toBeNull()
  })

  it('spends the key after an answer, so the next write gets a new one', async () => {
    const { submitter, sender } = setup(async () => 'ok')
    await submitter.submit({ amount: 100 })
    await submitter.submit({ amount: 100 })
    expect(sender.mock.calls.map((c) => c[0])).toEqual(['key-1', 'key-2'])
    expect(submitter.hasUnanswered()).toBe(false)
  })

  it('keeps the key after a lost answer and re-sends the same one', async () => {
    let calls = 0
    const { submitter, sender } = setup(async () => {
      if (++calls === 1) throw err(0, 'NETWORK_ERROR')
      return 'ok'
    })
    const first = await submitter.submit({ amount: 100 })
    expect(first.kind).toBe('uncertain')
    expect(submitter.hasUnanswered()).toBe(true)
    expect(await submitter.submit({ amount: 100 })).toEqual({ kind: 'done', result: 'ok' })
    expect(sender.mock.calls.map((c) => c[0])).toEqual(['key-1', 'key-1'])
  })

  it.each([500, 503, 429])('treats %i as uncertain and keeps the key', async (status) => {
    const { submitter } = setup(async () => {
      throw err(status)
    })
    expect((await submitter.submit({ amount: 1 })).kind).toBe('uncertain')
    expect(submitter.hasUnanswered()).toBe(true)
  })

  it('treats "still running" as uncertain', async () => {
    const { submitter } = setup(async () => {
      throw err(409, 'IDEMPOTENCY_IN_PROGRESS')
    })
    expect((await submitter.submit({ amount: 1 })).kind).toBe('uncertain')
  })

  it('treats an unexpected error as uncertain', async () => {
    const { submitter } = setup(async () => {
      throw new TypeError('boom')
    })
    expect((await submitter.submit({ amount: 1 })).kind).toBe('uncertain')
  })

  it('spends the key on a definite 4xx, so a corrected request starts fresh', async () => {
    let calls = 0
    const { submitter, sender } = setup(async () => {
      if (++calls === 1) throw err(422, 'REFUND_EXCEEDS_REFUNDABLE')
      return 'ok'
    })
    const first = await submitter.submit({ amount: 999 })
    expect(first).toMatchObject({ kind: 'rejected' })
    expect(submitter.hasUnanswered()).toBe(false)
    await submitter.submit({ amount: 100 })
    expect(sender.mock.calls.map((c) => c[0])).toEqual(['key-1', 'key-2'])
  })

  it('uses a new key when the request changes after an uncertain answer', async () => {
    let calls = 0
    const { submitter, sender } = setup(async () => {
      if (++calls === 1) throw err(0, 'NETWORK_ERROR')
      return 'ok'
    })
    await submitter.submit({ amount: 100 })
    await submitter.submit({ amount: 200 })
    expect(sender.mock.calls.map((c) => c[0])).toEqual(['key-1', 'key-2'])
  })

  it('binds the key to the scope (another order never reuses it)', async () => {
    let calls = 0
    const { submitter, sender } = setup(async () => {
      if (++calls === 1) throw err(0)
      return 'ok'
    })
    await submitter.submit({ amount: 100 }, 'order-a')
    await submitter.submit({ amount: 100 }, 'order-b')
    expect(sender.mock.calls[0]?.[0]).not.toBe(sender.mock.calls[1]?.[0])
  })

  it('discard drops the stored attempt', async () => {
    const { submitter } = setup(async () => {
      throw err(0)
    })
    await submitter.submit({ amount: 1 })
    submitter.discard()
    expect(submitter.hasUnanswered()).toBe(false)
  })
})
