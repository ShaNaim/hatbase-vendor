import { describe, expect, it, vi } from 'vitest'
import { HaatbaseError } from '@/lib/haatbase/errors'
import { checkFile, declaredType, UploadError, uploadMedia, type UploadDeps } from './upload'

const file = (name = 'a.png', type = 'image/png', bytes = 10) =>
  new File([new Uint8Array(bytes)], name, { type })
const media = (status: string, extra: object = {}) => ({ id: 'm1', status, error: null, ...extra })

function deps(over: { statuses?: string[]; putStatus?: number; putThrows?: boolean } = {}) {
  const calls: string[] = []
  const statuses = [...(over.statuses ?? ['ready'])]
  const api = {
    post: vi.fn(async (path: string, _body?: unknown): Promise<unknown> => {
      calls.push(`POST ${path}`)
      if (path === 'media/uploads')
        return {
          data: {
            media: media('pending_upload'),
            upload: {
              url: 'http://storage.example/o',
              method: 'PUT',
              headers: { 'content-type': 'image/png' },
            },
          },
        }
      return { data: media(statuses.shift() ?? 'ready') }
    }),
    get: vi.fn(async (path: string): Promise<unknown> => {
      calls.push(`GET ${path}`)
      return { data: media(statuses.shift() ?? 'ready') }
    }),
  }
  const put = vi.fn(async () => {
    calls.push('PUT storage')
    if (over.putThrows) throw new TypeError('Failed to fetch')
    return new Response(null, { status: over.putStatus ?? 200 })
  })
  return {
    api,
    put,
    calls,
    deps: {
      api: api as unknown as UploadDeps['api'],
      fetch: put as unknown as typeof fetch,
      sleep: async () => {},
    },
  }
}

describe('checkFile', () => {
  it('accepts pictures and csv', () => {
    expect(checkFile(file(), 'product')).toBeNull()
    expect(checkFile(file('p.csv', 'application/vnd.ms-excel'), 'import')).toBeNull()
    expect(declaredType(file('p.CSV', ''), 'import')).toBe('text/csv')
  })
  it('refuses the wrong type, empty and oversized files in words', () => {
    expect(checkFile(file('a.pdf', 'application/pdf'), 'product')).toMatch(/Choose a JPEG/)
    expect(checkFile(file('a.png', 'image/png', 0), 'product')).toMatch(/empty/)
    expect(
      checkFile({ name: 'a.png', type: 'image/png', size: 11 * 1024 * 1024 }, 'product'),
    ).toMatch(/too large/)
    expect(checkFile(file('a.png', 'image/png'), 'import')).toMatch(/CSV/)
  })
})

describe('uploadMedia', () => {
  it('asks, sends the exact bytes with the announced headers, completes and returns the ready media', async () => {
    const d = deps()
    const out = await uploadMedia(file(), { purpose: 'product', alt: 'A diya' }, d.deps)
    expect(out.status).toBe('ready')
    expect(d.calls).toEqual(['POST media/uploads', 'PUT storage', 'POST media/m1/complete'])
    expect(d.api.post.mock.calls[0]![1]).toMatchObject({
      purpose: 'product',
      filename: 'a.png',
      contentType: 'image/png',
      sizeBytes: 10,
      alt: 'A diya',
    })
    const [url, init] = d.put.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://storage.example/o')
    expect(init).toMatchObject({
      method: 'PUT',
      headers: { 'content-type': 'image/png' },
      credentials: 'omit',
    })
    expect(init.body).toBeInstanceOf(File)
  })

  it('polls until processing ends', async () => {
    const d = deps({ statuses: ['processing', 'processing', 'ready'] })
    const out = await uploadMedia(file(), { purpose: 'product' }, d.deps)
    expect(out.status).toBe('ready')
    expect(d.calls.filter((c) => c.startsWith('GET'))).toHaveLength(2)
  })

  it('reports a failed processing with the API reason', async () => {
    const d = deps({ statuses: ['failed'] })
    d.api.post.mockImplementationOnce(async () => ({
      data: {
        media: media('pending_upload'),
        upload: { url: 'http://s/o', method: 'PUT', headers: {} },
      },
    }))
    d.api.post.mockImplementationOnce(async () => ({
      data: media('failed', { error: 'Not an image' }),
    }))
    await expect(uploadMedia(file(), { purpose: 'product' }, d.deps)).rejects.toMatchObject({
      step: 'process',
      message: 'Not an image',
    })
  })

  it('does not call the API for a bad file', async () => {
    const d = deps()
    await expect(
      uploadMedia(file('a.pdf', 'application/pdf'), { purpose: 'product' }, d.deps),
    ).rejects.toBeInstanceOf(UploadError)
    expect(d.api.post).not.toHaveBeenCalled()
  })

  it('names the send step when the browser cannot reach storage (for example CORS)', async () => {
    const d = deps({ putThrows: true })
    const err = await uploadMedia(file(), { purpose: 'product' }, d.deps).catch((e) => e)
    expect(err).toMatchObject({ step: 'send' })
    expect(err.cause).toBeInstanceOf(TypeError)
    expect(d.calls).not.toContain('POST media/m1/complete')
  })

  it('names the send step when storage answers an error', async () => {
    const d = deps({ putStatus: 403 })
    await expect(uploadMedia(file(), { purpose: 'product' }, d.deps)).rejects.toMatchObject({
      step: 'send',
      message: expect.stringContaining('403'),
    })
  })

  it('lets a plan limit from the API through untouched', async () => {
    const d = deps()
    d.api.post.mockRejectedValueOnce(
      new HaatbaseError({ status: 402, code: 'PLAN_LIMIT_REACHED', message: 'storage.gb' }),
    )
    await expect(uploadMedia(file(), { purpose: 'product' }, d.deps)).rejects.toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
    })
    expect(d.put).not.toHaveBeenCalled()
  })

  it('stops waiting when processing takes too long', async () => {
    const d = deps({ statuses: ['processing', 'processing', 'processing'] })
    await expect(
      uploadMedia(file(), { purpose: 'product' }, { ...d.deps, waitMs: -1 }),
    ).rejects.toMatchObject({ step: 'process' })
  })
})
