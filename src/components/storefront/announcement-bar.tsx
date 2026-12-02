import { safeExternalUrl } from '@/lib/safe-url'
import type { LocalText } from '@/features/catalog/localise'

/** The store's announcement. Shown only when the store enabled it and wrote some text. */
export function AnnouncementBar({
  text,
  url,
}: {
  text: LocalText
  url: string | null | undefined
}) {
  const href = safeExternalUrl(url)
  const body = <span lang={text.lang}>{text.text}</span>
  return (
    <div className="bg-footer text-center text-footer-foreground">
      <div className="mx-auto flex min-h-11 max-w-6xl items-center justify-center px-4 py-1 text-sm sm:px-6">
        {href ? (
          <a href={href} rel="noopener noreferrer" className="underline">
            {body}
          </a>
        ) : (
          <p>{body}</p>
        )}
      </div>
    </div>
  )
}
