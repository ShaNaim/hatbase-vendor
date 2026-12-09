// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadInvoice, invoiceFileName } from './invoice'

vi.mock('@/lib/navigate', () => ({ navigate: vi.fn(), reload: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

describe('invoiceFileName', () => {
  it('uses the name the API gives', () => {
    expect(invoiceFileName('attachment; filename="INV-000123.pdf"', 5)).toBe('INV-000123.pdf')
  })
  it('falls back to the order number for a missing or odd header', () => {
    expect(invoiceFileName(null, 5)).toBe('order-5.pdf')
    expect(invoiceFileName('attachment', 5)).toBe('order-5.pdf')
    expect(invoiceFileName('attachment; filename="x.exe"', 5)).toBe('order-5.pdf')
  })
  it('keeps a path out of the name', () => {
    expect(invoiceFileName('attachment; filename="../../evil.pdf"', 5)).toBe('....evil.pdf')
  })
})

describe('downloadInvoice', () => {
  it('asks for the pdf through the staff handler and saves it under the API name', async () => {
    const fetchMock = vi.fn(
      async (_url: string) =>
        new Response('%PDF-1.7', {
          status: 200,
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': 'attachment; filename="INV-000007.pdf"',
          },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const id = '11111111-1111-4111-8111-111111111111'
    expect(await downloadInvoice(id, 9)).toBe('INV-000007.pdf')
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`/admin/api/orders/${id}/invoice.pdf`)
    expect(click).toHaveBeenCalledOnce()
  })

  it('turns a 503 into an error instead of saving a page of JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: 'PDF_UNAVAILABLE', message: 'down' } }), {
            status: 503,
          }),
      ),
    )
    await expect(downloadInvoice('11111111-1111-4111-8111-111111111111', 9)).rejects.toMatchObject({
      status: 503,
      code: 'PDF_UNAVAILABLE',
    })
  })
})
