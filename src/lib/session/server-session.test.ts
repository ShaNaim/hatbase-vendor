import { describe, expect, it } from 'vitest'
import { looksLikeRefreshLoop } from './server-session'

describe('refresh loop guard', () => {
  it('treats a very recent refresh marker as a loop, an old or missing one as a normal expiry', () => {
    expect(looksLikeRefreshLoop(String(1000), 1005)).toBe(true)
    expect(looksLikeRefreshLoop(String(1000), 1100)).toBe(false)
    expect(looksLikeRefreshLoop(undefined, 1000)).toBe(false)
    expect(looksLikeRefreshLoop('abc', 1000)).toBe(false)
  })
})
