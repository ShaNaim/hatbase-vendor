/**
 * One error type for everything that can go wrong talking to the Haatbase API:
 * an `{ error: { code, message, details } }` body, a body that is not JSON
 * (a proxy's HTML page, say), a missing key, or no network at all.
 */

export type HaatbaseErrorInit = {
  status: number
  code: string
  message: string
  details?: unknown
  requestId?: string
  retryAfter?: number
  cause?: unknown
}

export class HaatbaseError extends Error {
  /** HTTP status, or 0 when no response arrived. */
  readonly status: number
  /** The API's stable machine-readable code, or one of ours (see below). */
  readonly code: string
  readonly details: unknown
  /** From the body's `requestId`, or the `X-Request-Id` header. Quote it in a support request. */
  readonly requestId: string | undefined
  /** Seconds to wait, from the `Retry-After` header (429 and 503). */
  readonly retryAfter: number | undefined

  constructor(init: HaatbaseErrorInit) {
    super(init.message, init.cause === undefined ? undefined : { cause: init.cause })
    this.name = 'HaatbaseError'
    this.status = init.status
    this.code = init.code
    this.details = init.details
    this.requestId = init.requestId
    this.retryAfter = init.retryAfter
  }

  /** Codes made up by this client rather than sent by the API. */
  static readonly NETWORK = 'NETWORK_ERROR'
  static readonly NON_JSON = 'NON_JSON_RESPONSE'
  static readonly MISSING_KEY = 'MISSING_API_KEY'
}

/** A key the caller needed was not configured. Thrown before any request is made. */
export class MissingKeyError extends HaatbaseError {
  constructor(variable: string) {
    super({
      status: 0,
      code: HaatbaseError.MISSING_KEY,
      message: `${variable} is not set. Add it to .env.local (see .env.example).`,
    })
    this.name = 'MissingKeyError'
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined
  if (/^\d+$/.test(value.trim())) return Number(value)
  const at = Date.parse(value) // the HTTP-date form
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - Date.now()) / 1000))
}

/** Builds an error from a failed response and whatever body openapi-fetch gave back. */
export function errorFromResponse(response: Response, body: unknown): HaatbaseError {
  const headerId = response.headers.get('x-request-id') ?? undefined
  const retryAfter = parseRetryAfter(response.headers.get('retry-after'))
  const base = { status: response.status, retryAfter }

  if (isRecord(body) && isRecord(body.error) && typeof body.error.code === 'string') {
    const requestId = typeof body.requestId === 'string' ? body.requestId : headerId
    return new HaatbaseError({
      ...base,
      code: body.error.code,
      message: typeof body.error.message === 'string' ? body.error.message : body.error.code,
      details: body.error.details,
      requestId,
    })
  }

  // Not the documented shape: an HTML error page, plain text, or an empty body.
  const text = typeof body === 'string' ? body.trim().slice(0, 200) : ''
  return new HaatbaseError({
    ...base,
    code: HaatbaseError.NON_JSON,
    message: `The API answered ${response.status}${response.statusText ? ` ${response.statusText}` : ''} with an unexpected body${text ? `: ${text}` : '.'}`,
    requestId: headerId,
  })
}

export function errorFromNetwork(cause: unknown): HaatbaseError {
  return new HaatbaseError({
    status: 0,
    code: HaatbaseError.NETWORK,
    message: 'Could not reach the Haatbase API.',
    cause,
  })
}

type Settled<D> = { data?: D; error?: unknown; response: Response }

/**
 * Turns an openapi-fetch call into its data, or throws a `HaatbaseError`.
 *
 *   const info = await unwrap(client.GET('/v1/store/info'))
 *
 * Pass the promise itself so a network failure is wrapped too.
 */
export async function unwrap<R extends Settled<unknown>>(
  call: Promise<R> | R,
): Promise<Exclude<R['data'], undefined>> {
  let result: R
  try {
    result = await call
  } catch (cause) {
    if (cause instanceof HaatbaseError) throw cause
    throw errorFromNetwork(cause)
  }
  if (!result.response.ok) throw errorFromResponse(result.response, result.error)
  return result.data as Exclude<R['data'], undefined>
}
