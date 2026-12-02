import type { CollectionSeed } from './types'

export const collections: CollectionSeed[] = [
  {
    slug: 'featured',
    title: 'Featured',
    description: 'The pieces we would show you first.',
    sort: 1,
    products: [
      'nakshi-kantha-throw',
      'terracotta-planter-pot',
      'jute-storage-basket',
      'kantha-cushion-cover',
      'handmade-clay-mug',
      'round-jute-mat',
      'diya-set-of-6',
      'mati-and-moni-gift-hamper',
    ],
  },
  {
    slug: 'new-arrivals',
    title: 'New arrivals',
    description: 'Recently added to the shelf.',
    sort: 2,
    products: [
      'kantha-baby-quilt',
      'kantha-framed-panel',
      'glazed-planter',
      'jute-wall-hanging',
      'black-clay-bud-vase',
      'kantha-tote-bag',
    ],
  },
  {
    slug: 'gift-ideas',
    title: 'Gift ideas',
    description: 'Sets and small pieces that are easy to give.',
    sort: 3,
    products: [
      'mati-and-moni-gift-hamper',
      'mug-and-coaster-gift-set',
      'cushion-and-diya-gift-set',
      'diya-set-of-6',
      'clay-coaster-set',
    ],
  },
  {
    slug: 'for-the-table',
    title: 'For the table',
    description: 'Mugs, plates, bowls and runners.',
    sort: 4,
    products: [
      'handmade-clay-mug',
      'clay-dinner-plate',
      'clay-curry-bowl',
      'clay-coaster-set',
      'jute-table-runner',
      'kantha-table-runner',
    ],
  },
]
