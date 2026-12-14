/**
 * Remembers recent event ids so a repeated delivery (a retry, a replay) is answered 200 without
 * doing the work again. In memory is enough: expiring a tag twice is harmless, so losing the
 * list on a restart, or having one list per server instance, only costs a repeated refresh.
 * Bounded in size and time, so it cannot grow without end.
 */
export function createDedupe(options: { ttlMs?: number; max?: number } = {}) {
  const ttlMs = options.ttlMs ?? 10 * 60_000
  const max = options.max ?? 2000
  const seen = new Map<string, number>()

  function prune(now: number) {
    for (const [id, at] of seen) {
      if (now - at > ttlMs) seen.delete(id)
      else break // entries are in insertion order, so the rest are newer
    }
    while (seen.size > max) {
      const oldest = seen.keys().next().value
      if (oldest === undefined) break
      seen.delete(oldest)
    }
  }

  return {
    has(id: string, now = Date.now()): boolean {
      prune(now)
      return seen.has(id)
    },
    add(id: string, now = Date.now()): void {
      seen.delete(id)
      seen.set(id, now)
      prune(now)
    },
    get size() {
      return seen.size
    },
  }
}

export type Dedupe = ReturnType<typeof createDedupe>
