// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useUrlFilters } from './hooks'

const replace = vi.fn()
let search = 'q=diya'
// Like Next: the same object until the address changes.
let cached = { search, params: new URLSearchParams(search) }
const currentParams = () => {
  if (cached.search !== search) cached = { search, params: new URLSearchParams(search) }
  return cached.params
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/admin/orders',
  useSearchParams: () => currentParams(),
}))

const KEYS = ['q', 'status', 'source'] as const

describe('useUrlFilters', () => {
  it('reads the filters from the address', () => {
    const { result } = renderHook(() => useUrlFilters(KEYS))
    expect(result.current[0]).toEqual({ q: 'diya', status: '', source: '' })
  })

  it('merges a change, drops empty values and replaces instead of pushing', () => {
    replace.mockReset()
    const { result } = renderHook(() => useUrlFilters(KEYS))
    act(() => result.current[1]({ status: 'pending', q: '' }))
    expect(replace).toHaveBeenCalledWith('/admin/orders?status=pending', { scroll: false })
  })

  it('keeps two quick changes together even before the address has caught up', () => {
    replace.mockReset()
    const { result } = renderHook(() => useUrlFilters(KEYS))
    act(() => {
      result.current[1]({ status: 'pending' })
      result.current[1]({ source: 'admin' })
    })
    expect(replace).toHaveBeenLastCalledWith('/admin/orders?q=diya&status=pending&source=admin', {
      scroll: false,
    })
  })

  it('keeps the latest change when the address catches up to an earlier one first', () => {
    replace.mockReset()
    search = 'q=diya'
    const { result, rerender } = renderHook(() => useUrlFilters(KEYS))
    act(() => {
      result.current[1]({ status: 'pending' })
      result.current[1]({ source: 'admin' })
    })
    // The router has only applied the first change so far.
    search = 'q=diya&status=pending'
    rerender()
    act(() => result.current[1]({ q: 'clay' }))
    expect(replace).toHaveBeenLastCalledWith('/admin/orders?q=clay&status=pending&source=admin', {
      scroll: false,
    })
  })

  it('starts from the address again after a change it never asked for', () => {
    replace.mockReset()
    search = 'q=diya'
    const { result, rerender } = renderHook(() => useUrlFilters(KEYS))
    act(() => result.current[1]({ status: 'pending' }))
    // The back button: an address this hook never asked for.
    search = 'source=storefront'
    rerender()
    act(() => result.current[1]({ q: 'pot' }))
    expect(replace).toHaveBeenLastCalledWith('/admin/orders?source=storefront&q=pot', {
      scroll: false,
    })
    search = 'q=diya'
  })
})
