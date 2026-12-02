import { EnvError } from './shared'
import { parsePublicEnv } from './public'
import { parseServerEnv } from './server'

function errorOf(fn: () => unknown): Error {
  try {
    fn()
  } catch (e) {
    return e as Error
  }
  throw new Error('expected a throw')
}

describe('parsePublicEnv', () => {
  it('uses local defaults when nothing is set', () => {
    expect(parsePublicEnv({})).toEqual({
      apiUrl: 'http://localhost:4000',
      publishableKey: undefined,
      siteUrl: 'http://localhost:3000',
    })
  })

  it('treats empty strings as unset', () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_HAATBASE_API_URL: '',
      NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY: '',
      NEXT_PUBLIC_SITE_URL: '  ',
    })
    expect(env.publishableKey).toBeUndefined()
    expect(env.apiUrl).toBe('http://localhost:4000')
  })

  it('accepts a pk_ key and trims trailing slashes', () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_HAATBASE_API_URL: 'https://api.example.com//',
      NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY: 'pk_test_abc',
    })
    expect(env.publishableKey).toBe('pk_test_abc')
    expect(env.apiUrl).toBe('https://api.example.com')
  })

  it('names the variable but never prints the value', () => {
    const err = errorOf(() =>
      parsePublicEnv({ NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY: 'sk_test_supersecretvalue' }),
    )
    expect(err).toBeInstanceOf(EnvError)
    expect(err.message).toContain('NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY')
    expect(err.message).not.toContain('supersecretvalue')
  })

  it('rejects a bad URL without echoing it', () => {
    const err = errorOf(() => parsePublicEnv({ NEXT_PUBLIC_SITE_URL: 'not a url zzz' }))
    expect(err.message).toContain('NEXT_PUBLIC_SITE_URL')
    expect(err.message).not.toContain('zzz')
  })
})

describe('parseServerEnv', () => {
  it('allows the key to be missing or empty', () => {
    expect(parseServerEnv({}).secretKey).toBeUndefined()
    expect(parseServerEnv({ HAATBASE_SECRET_KEY: '' }).secretKey).toBeUndefined()
  })

  it('accepts sk_test_ keys', () => {
    expect(parseServerEnv({ HAATBASE_SECRET_KEY: 'sk_test_abc' }).secretKey).toBe('sk_test_abc')
  })

  it('rejects live and publishable keys by name only', () => {
    for (const bad of ['sk_live_hunter2value', 'pk_test_hunter2value']) {
      const err = errorOf(() => parseServerEnv({ HAATBASE_SECRET_KEY: bad }))
      expect(err.message).toContain('HAATBASE_SECRET_KEY')
      expect(err.message).not.toContain('hunter2value')
    }
  })
})
