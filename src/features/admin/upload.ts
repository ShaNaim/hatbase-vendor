import type { MediaRow, MediaUpload } from './types'

export type UploadPurpose = 'product' | 'import' | 'store_asset'

const LIMITS: Record<UploadPurpose, { types: readonly string[]; maxBytes: number; what: string }> =
  {
    product: {
      types: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'],
      maxBytes: 10 * 1024 * 1024,
      what: 'a JPEG, PNG, WebP, AVIF or GIF picture of at most 10 MB',
    },
    // Logo, favicon, banner and share picture: the same pictures, shared by test and live.
    store_asset: {
      types: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'],
      maxBytes: 10 * 1024 * 1024,
      what: 'a JPEG, PNG, WebP, AVIF or GIF picture of at most 10 MB',
    },
    import: {
      types: ['text/csv'],
      maxBytes: 20 * 1024 * 1024,
      what: 'a CSV file of at most 20 MB',
    },
  }

/** A failure of the upload itself (not an API error): a readable message and which step broke. */
export class UploadError extends Error {
  constructor(
    message: string,
    readonly step: 'check' | 'presign' | 'send' | 'complete' | 'process',
    cause?: unknown,
  ) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'UploadError'
  }
}

export type UploadFile = { name: string; type: string; size: number }

type Api = {
  post: <T>(path: string, body?: unknown) => Promise<T>
  get: <T>(path: string) => Promise<T>
}

export type UploadDeps = {
  api: Api
  /** Sends the bytes to storage. Must NOT carry our cookies: this is a different origin. */
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  /** Gives up waiting for processing after this long. */
  waitMs?: number
  onStage?: (stage: 'preparing' | 'sending' | 'finishing' | 'processing') => void
}

/** What the API will be told the type is: browsers report a CSV as "" or an Excel type on some systems. */
export function declaredType(file: UploadFile, purpose: UploadPurpose): string {
  if (purpose === 'import' && /\.csv$/i.test(file.name)) return 'text/csv'
  return file.type
}

/** Plain-words check before any request; null means fine. */
export function checkFile(file: UploadFile, purpose: UploadPurpose): string | null {
  const rule = LIMITS[purpose]
  if (!rule.types.includes(declaredType(file, purpose))) return `Choose ${rule.what}.`
  if (file.size <= 0) return 'That file is empty.'
  if (file.size > rule.maxBytes) return `That file is too large. Choose ${rule.what}.`
  return null
}

/**
 * The whole upload: ask for a presigned URL, PUT the exact bytes to it, say "complete", then wait
 * until the API has made its renditions (`ready`). Errors from our own API keep their
 * `HaatbaseError` shape (a plan limit stays a plan limit); the rest are `UploadError`.
 */
export async function uploadMedia(
  file: UploadFile & Blob,
  options: { purpose: UploadPurpose; alt?: string },
  deps: UploadDeps,
): Promise<MediaRow> {
  const problem = checkFile(file, options.purpose)
  if (problem) throw new UploadError(problem, 'check')
  const doFetch = deps.fetch ?? globalThis.fetch.bind(globalThis)
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const contentType = declaredType(file, options.purpose)

  deps.onStage?.('preparing')
  const presigned = await deps.api.post<{ data: MediaUpload }>('media/uploads', {
    purpose: options.purpose,
    filename: file.name,
    contentType,
    sizeBytes: file.size,
    ...(options.alt ? { alt: options.alt } : {}),
  })
  const { media, upload } = presigned.data

  deps.onStage?.('sending')
  let sent: Response
  try {
    // Exactly the bytes and headers the API announced; no cookies, no extra headers.
    sent = await doFetch(upload.url, {
      method: upload.method || 'PUT',
      headers: upload.headers,
      body: file,
      credentials: 'omit',
    })
  } catch (cause) {
    throw new UploadError(
      'The browser could not send the file to storage. Check your connection and try again.',
      'send',
      cause,
    )
  }
  if (!sent.ok)
    throw new UploadError(`Storage refused the file (it answered ${sent.status}).`, 'send')

  deps.onStage?.('finishing')
  let current = (await deps.api.post<{ data: MediaRow }>(`media/${media.id}/complete`)).data

  deps.onStage?.('processing')
  const deadline = Date.now() + (deps.waitMs ?? 60_000)
  while (current.status === 'processing' || current.status === 'pending_upload') {
    if (Date.now() > deadline)
      throw new UploadError(
        'The picture is still being prepared. Try again in a minute.',
        'process',
      )
    await sleep(800)
    current = (await deps.api.get<{ data: MediaRow }>(`media/${media.id}`)).data
  }
  if (current.status === 'failed')
    throw new UploadError(current.error || 'The platform could not use that file.', 'process')
  return current
}
