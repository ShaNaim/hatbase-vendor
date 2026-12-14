import { describe, expect, it } from 'vitest'
import { checklist, liveModeRequest, liveModeView } from './onboarding'

const items = (done: boolean[]) =>
  done.map((d, i) => ({
    key: [
      'owner_activated',
      'store_profile_completed',
      'api_key_used',
      'live_mode_requested',
      'new_thing',
    ][i]!,
    label: `Step ${i + 1}`,
    done: d,
  }))
const data = (done: boolean[]) => ({
  items: items(done),
  progress: { done: done.filter(Boolean).length, total: done.length },
})

describe('checklist', () => {
  it('counts, links each known item to where it is finished, and leaves unknown ones unlinked', () => {
    const c = checklist(data([true, false, false, false, false]))
    expect(c).toMatchObject({ done: 1, total: 5, complete: false })
    expect(c.items.find((i) => i.key === 'store_profile_completed')?.href).toBe(
      '/admin/settings/store',
    )
    expect(c.items.find((i) => i.key === 'api_key_used')?.href).toBe('/admin/developers')
    expect(c.items.find((i) => i.key === 'live_mode_requested')?.href).toBe('#live-mode')
    expect(c.items.find((i) => i.key === 'new_thing')?.href).toBeNull()
  })
  it('is complete only when every item is done, and never for an empty list', () => {
    expect(checklist(data([true, true, true, true])).complete).toBe(true)
    expect(checklist(data([true, true, true, false])).complete).toBe(false)
    expect(checklist({ items: [], progress: { done: 0, total: 0 } }).complete).toBe(false)
  })
})

describe('liveModeView', () => {
  const request = (extra = {}) => ({
    id: 'r',
    status: 'pending' as const,
    message: null,
    reviewNote: null,
    reviewedAt: null,
    createdAt: '2026-12-10T00:00:00.000Z',
    ...extra,
  })
  it('offers the request from not requested and rejected only', () => {
    expect(liveModeView({ status: 'not_requested', request: null })).toMatchObject({
      canRequest: true,
      state: 'not_requested',
    })
    expect(
      liveModeView({
        status: 'rejected',
        request: request({ status: 'rejected', reviewNote: 'Add a phone number' }),
      }),
    ).toMatchObject({
      canRequest: true,
      state: 'rejected',
    })
    expect(liveModeView({ status: 'requested', request: request() }).canRequest).toBe(false)
    expect(
      liveModeView({ status: 'approved', request: request({ status: 'approved' }) }).canRequest,
    ).toBe(false)
  })
  it('words pending, approved and refused states, with the reviewer’s note', () => {
    expect(liveModeView({ status: 'requested', request: request() }).lines[0]).toContain(
      '10 Dec 2026',
    )
    expect(liveModeView({ status: 'approved', request: null }).title).toMatch(/approved/)
    expect(
      liveModeView({
        status: 'rejected',
        request: request({ status: 'rejected', reviewNote: 'Add a phone number' }),
      }).lines[0],
    ).toContain('Add a phone number')
  })
})

describe('liveModeRequest', () => {
  it('describes the call and sends nothing', () => {
    expect(liveModeRequest('  ready  ').request).toEqual({
      method: 'POST',
      path: 'live-mode/request',
      body: { message: 'ready' },
    })
    expect(liveModeRequest('   ').request.body).toEqual({})
    expect(liveModeRequest('x'.repeat(3000)).request.body.message).toHaveLength(2000)
    expect(liveModeRequest('').lines.join(' ')).toMatch(/review/)
  })
})
