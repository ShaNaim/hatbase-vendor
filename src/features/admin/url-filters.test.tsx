// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useUrlFilters } from './hooks'

const replace = vi.fn()
const search = 'q=diya'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/admin/orders',
  useSearchParams: () => new URLSearchParams(search),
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
})
