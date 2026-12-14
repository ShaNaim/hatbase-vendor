/**
 * Signing and checking of Haatbase webhook deliveries. Plain Node crypto, no framework imports,
 * so the receiver, the `webhook:send` script and the tests all use the same two functions.
 *
 * Header: `Haatbase-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>." + rawBody)>`.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export const SIGNATURE_HEADER = 'Haatbase-Signature'
/** A signature older (or further in the future) than this many seconds is refused. */
export const TOLERANCE_SECONDS = 300

const HEX64 = /^[0-9a-f]{64}$/i

export function sign(secret: string, timestamp: number, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
}

export function signatureHeader(secret: string, rawBody: string, now: Date = new Date()): string {
  const t = Math.floor(now.getTime() / 1000)
  return `t=${t},v1=${sign(secret, t, rawBody)}`
}

function parseHeader(header: string): { t: number; signatures: string[] } | null {
  let t: number | null = null
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const at = part.indexOf('=')
    if (at < 1) continue
    const key = part.slice(0, at).trim()
    const value = part.slice(at + 1).trim()
    if (key === 't' && /^\d{1,12}$/.test(value)) t = Number(value)
    else if (key === 'v1' && HEX64.test(value)) signatures.push(value)
  }
  return t === null || signatures.length === 0 ? null : { t, signatures }
}

/**
 * True when the header holds a valid signature of `rawBody` made with ANY of `secrets` (a list
 * lets a secret rotation overlap) and the timestamp is within the tolerance. Every comparison
 * is constant time and every secret is always tried, so timing says nothing about which failed.
 */
export function verifySignature(
  header: string | null,
  rawBody: string,
  secrets: readonly string[],
  now: Date = new Date(),
): boolean {
  if (!header || header.length > 400) return false
  const parsed = parseHeader(header)
  if (!parsed) return false
  const nowSeconds = Math.floor(now.getTime() / 1000)
  const fresh = Math.abs(nowSeconds - parsed.t) <= TOLERANCE_SECONDS
  let ok = false
  for (const secret of secrets) {
    const expected = Buffer.from(sign(secret, parsed.t, rawBody), 'hex')
    for (const given of parsed.signatures) {
      if (timingSafeEqual(expected, Buffer.from(given, 'hex'))) ok = true
    }
  }
  return fresh && ok
}
