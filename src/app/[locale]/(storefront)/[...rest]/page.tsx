import { notFound } from 'next/navigation'

// Unknown paths under a locale land here so the localized not-found page renders
// inside the storefront layout, with the header and footer.
export default function CatchAll() {
  notFound()
}
