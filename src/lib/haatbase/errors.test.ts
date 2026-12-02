import {
  errorFromNetwork,
  errorFromResponse,
  HaatbaseError,
  MissingKeyError,
  unwrap,
} from './errors'
import { createPublicClient } from './public'
import { createSecretClient } from './secret-client'

const res = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers })

describe('errorFromResponse', () => {
  it('reads the documented error body', () => {
    const err = errorFromResponse(res(422, { 'retry-after': '7' }), {
      error: { code: 'VALIDATION_ERROR', message: 'Bad input', details: [{ path: 'name' }] },
      requestId: 'req_1',
    })
    expect(err).toBeInstanceOf(HaatbaseError)
    expect(err).toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Bad input',
      requestId: 'req_1',
      retryAfter: 7,
    })
    expect(err.details).toEqual([{ path: 'name' }])
  })

  it('falls back to the X-Request-Id header', () => {
    const err = errorFromResponse(res(500, { 'x-request-id': 'hdr_9' }), {
      error: { code: 'INTERNAL', message: 'Oops' },
    })
    expect(err.requestId).toBe('hdr_9')
  })

  it('handles a non-JSON body', () => {
    const err = errorFromResponse(res(502), '<html>Bad gateway</html>')
    expect(err.code).toBe(HaatbaseError.NON_JSON)
    expect(err.status).toBe(502)
    expect(err.message).toContain('Bad gateway')
  })

  it('handles an empty body and an HTTP-date Retry-After', () => {
    const when = new Date(Date.now() + 30_000).toUTCString()
    const err = errorFromResponse(res(503, { 'retry-after': when }), undefined)
    expect(err.code).toBe(HaatbaseError.NON_JSON)
    expect(err.retryAfter).toBeGreaterThan(20)
  })
})

describe('unwrap', () => {
  it('returns data on success', async () => {
    await expect(unwrap(Promise.resolve({ data: { ok: 1 }, response: res(200) }))).resolves.toEqual(
      {
        ok: 1,
      },
    )
  })

  it('throws a HaatbaseError for an error response', async () => {
    const call = Promise.resolve({
      error: { error: { code: 'NOT_FOUND', message: 'No such product' }, requestId: 'r' },
      response: res(404),
    })
    await expect(unwrap(call)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' })
  })

  it('does not treat an empty 204 as an error', async () => {
    await expect(unwrap(Promise.resolve({ data: undefined, response: res(204) }))).resolves.toBe(
      undefined,
    )
  })

  it('wraps a network failure', async () => {
    const boom = new TypeError('fetch failed')
    const err = await unwrap(Promise.reject(boom)).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HaatbaseError)
    expect(err).toMatchObject({ status: 0, code: HaatbaseError.NETWORK, cause: boom })
    expect(errorFromNetwork(boom).message).not.toContain('fetch failed')
  })
})

describe('clients', () => {
  it('createPublicClient throws a typed error without a key', () => {
    expect(() => createPublicClient({ apiUrl: 'http://x', publishableKey: undefined })).toThrow(
      MissingKeyError,
    )
  })

  it('sends the publishable key in X-Haatbase-Key', async () => {
    const fetchMock = vi.fn(async (_req: Request) => Response.json({}))
    const client = createPublicClient({ apiUrl: 'http://api.test', publishableKey: 'pk_test_abc' })
    await client.GET('/v1/store/info', { fetch: fetchMock })
    expect(fetchMock.mock.calls[0]?.[0].headers.get('x-haatbase-key')).toBe('pk_test_abc')
  })

  it('createSecretClient sends a bearer token and requires a key', async () => {
    expect(() => createSecretClient({ apiUrl: 'http://x', secretKey: '' })).toThrow(MissingKeyError)
    const fetchMock = vi.fn(async (_req: Request) => Response.json({}))
    const client = createSecretClient({ apiUrl: 'http://api.test', secretKey: 'sk_test_abc' })
    await client.GET('/v1/admin/store', { fetch: fetchMock })
    expect(fetchMock.mock.calls[0]?.[0].headers.get('authorization')).toBe('Bearer sk_test_abc')
  })
})
