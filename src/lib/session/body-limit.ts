/**
 * Reads a request body as text, refusing more than `max` bytes. The `Content-Length` header is
 * checked first (a cheap refusal), and the bytes are counted while reading, so a body that lies
 * about its length or is chunked is cut off too. Returns null when it is too large.
 */
export async function readTextLimited(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > max) return null
  if (!request.body) return ''
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let total = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel()
      return null
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}
