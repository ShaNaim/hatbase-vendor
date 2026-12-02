import { cn } from './utils'

describe('cn', () => {
  it('merges conflicting tailwind classes', () => {
    expect(cn('px-2', 'px-4', undefined)).toBe('px-4')
  })
})
