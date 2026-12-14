import { GET } from './route'

describe('GET /api/health', () => {
  it('answers 200 and is never cached', async () => {
    const res = GET()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ status: 'ok' })
  })

  it('does not call the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    GET()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})
