/** Serialises JSON-LD for a `<script type="application/ld+json">` without letting the data close it. */
export function toJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll(String.fromCharCode(0x2028), '\\u2028')
    .replaceAll(String.fromCharCode(0x2029), '\\u2029')
}

/** 320000 -> "3200.00": integer paisa to a decimal string, no floats. */
export function paisaToDecimal(paisa: number): string {
  if (!Number.isSafeInteger(paisa)) throw new RangeError('paisa must be an integer')
  const value = BigInt(paisa)
  const abs = value < 0n ? -value : value
  const text = `${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`
  return value < 0n ? `-${text}` : text
}

type Availability = 'https://schema.org/InStock' | 'https://schema.org/OutOfStock'
const availability = (inStock: boolean): Availability =>
  inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'

export type ProductLdInput = {
  name: string
  description: string | undefined
  url: string
  images: string[]
  sku: string | undefined
  minPrice: number
  maxPrice: number
  inStock: boolean
  currency: string
}

export function productJsonLd(p: ProductLdInput) {
  const offers =
    p.minPrice === p.maxPrice
      ? {
          '@type': 'Offer',
          url: p.url,
          price: paisaToDecimal(p.minPrice),
          priceCurrency: p.currency,
          availability: availability(p.inStock),
        }
      : {
          '@type': 'AggregateOffer',
          lowPrice: paisaToDecimal(p.minPrice),
          highPrice: paisaToDecimal(p.maxPrice),
          priceCurrency: p.currency,
          availability: availability(p.inStock),
        }
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    ...(p.description ? { description: p.description } : {}),
    url: p.url,
    ...(p.images.length > 0 ? { image: p.images } : {}),
    ...(p.sku ? { sku: p.sku } : {}),
    offers,
  }
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  }
}
