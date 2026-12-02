import { sanitizeStoreHtml } from '@/features/catalog/sanitize'
import { cn } from '@/lib/utils'

/** Renders HTML from the API after a second, strict sanitising pass (server only). */
export function HtmlContent({
  html,
  lang,
  className,
}: {
  html: string
  lang?: string | undefined
  className?: string
}) {
  const clean = sanitizeStoreHtml(html)
  if (!clean) return null
  return (
    <div
      lang={lang}
      className={cn('prose-store', className)}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  )
}
