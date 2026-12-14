import { errorFromNetwork, errorFromResponse } from '@/lib/haatbase/errors'
import { buildPath, loginUrl } from './client'
import { navigate } from '@/lib/navigate'
import { billingInvoiceFileName } from './billing'

/** The file name the API puts in `Content-Disposition` (`INV-000123.pdf`), or a plain fallback. */
export function invoiceFileName(header: string | null, number: number): string {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header ?? '')
  const name = m?.[1] ? decodeURIComponent(m[1]).replace(/[^\w.\- ]/g, '') : ''
  return name.endsWith('.pdf') && name.length > 4 ? name : `order-${number}.pdf`
}

/**
 * Downloads the invoice PDF through the staff handler. The PDF is read as a file (not shown in a
 * tab), so a failure (503 while the renderer is down, 403 without permission) becomes an error
 * the page can show, instead of a page of JSON.
 */
export function downloadInvoice(orderId: string, number: number): Promise<string> {
  return downloadPdf(`orders/${orderId}/invoice.pdf`, (h) => invoiceFileName(h, number))
}

/** The platform's invoice to this store (Billing). */
export function downloadBillingInvoice(invoiceId: string, number: string): Promise<string> {
  return downloadPdf(`billing/invoices/${invoiceId}/pdf`, (h) => billingInvoiceFileName(h, number))
}

async function downloadPdf(path: string, fileName: (header: string | null) => string) {
  let response: Response
  try {
    response = await fetch(buildPath(path, {}), {
      credentials: 'same-origin',
      headers: { accept: 'application/pdf' },
    })
  } catch (cause) {
    throw errorFromNetwork(cause)
  }
  if (!response.ok) {
    const text = await response.text()
    let body: unknown = text
    try {
      body = JSON.parse(text)
    } catch {
      /* not JSON */
    }
    if (response.status === 401) navigate(loginUrl(`${location.pathname}${location.search}`))
    throw errorFromResponse(response, body)
  }
  const blob = await response.blob()
  const name = fileName(response.headers.get('content-disposition'))
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return name
}
