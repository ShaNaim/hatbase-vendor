import { toJsonLd } from '@/features/catalog/jsonld'

/** Structured data for search engines. `<` is escaped, so the data cannot close the script tag. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(data) }} />
}
