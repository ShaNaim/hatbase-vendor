import { describe, expect, it } from 'vitest'
import { HaatbaseError } from '../src/lib/haatbase/errors'
import { explainError, parseCommand } from './test-recipient'

const err = (status: number, code: string, retryAfter?: number) =>
  new HaatbaseError({ status, code, message: 'm', retryAfter })

describe('test-recipient', () => {
  it('parses add and verify', () => {
    expect(parseCommand(['add', '--email', 'a@b.co'])).toEqual({
      name: 'add',
      channel: 'email',
      address: 'a@b.co',
    })
    expect(parseCommand(['add', '--whatsapp', '+8801712345678'])).toMatchObject({
      channel: 'whatsapp',
    })
    expect(parseCommand(['verify', '--email', 'a@b.co', '--code', '123456'])).toEqual({
      name: 'verify',
      channel: 'email',
      address: 'a@b.co',
      code: '123456',
    })
    expect(parseCommand(['list'])).toEqual({ name: 'list' })
    expect(parseCommand([])).toEqual({ name: 'help' })
  })
  it('rejects bad input', () => {
    expect(() => parseCommand(['add'])).toThrow(/exactly one/)
    expect(() =>
      parseCommand(['add', '--email', 'a@b.co', '--whatsapp', '+8801712345678']),
    ).toThrow()
    expect(() => parseCommand(['add', '--whatsapp', '01712345678'])).toThrow(/country code/)
    expect(() => parseCommand(['verify', '--email', 'a@b.co'])).toThrow(/6-digit/)
    expect(() => parseCommand(['verify', '--email', 'a@b.co', '--code', '12'])).toThrow(/6-digit/)
    expect(() => parseCommand(['nope'])).toThrow(/Unknown command/)
  })
  it('explains errors', () => {
    expect(explainError(err(409, 'RECIPIENT_EXISTS'))).toMatch(/already/)
    expect(explainError(err(400, 'CODE_INVALID'))).toMatch(/Run "add" again/)
    expect(explainError(err(429, 'CODE_ATTEMPTS_EXCEEDED'))).toMatch(/new code/)
    expect(explainError(err(429, 'RATE_LIMITED', 30))).toMatch(/30 seconds/)
    expect(explainError(err(403, 'INSUFFICIENT_SCOPE'))).toMatch(/refused/)
  })
})
