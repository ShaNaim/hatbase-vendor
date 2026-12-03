// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import type * as NextIntl from 'next-intl'
import en from '../../messages/en.json'
import { fail, ok } from '@/features/catalog/errors'
import { CatalogErrorScreen } from '@/components/storefront/status-screen'
import { StoreImage } from '@/components/storefront/store-image'
import { ProductPurchase } from '@/components/storefront/product-purchase'
import { ProductListing } from '@/components/storefront/product-listing'
import { Pagination } from '@/components/storefront/pagination'
import HomePage from '@/app/[locale]/(storefront)/page'

type Intl = typeof NextIntl
const api = vi.hoisted(() => ({
  getStoreInfo: vi.fn(),
  getCategories: vi.fn(),
  getCollection: vi.fn(),
  listProducts: vi.fn(),
}))
vi.mock('@/features/catalog/api', () => api)
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: Record<string, unknown>) => (
    <a href={`/en${href as string}`} {...rest}>
      {children as string}
    </a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}))
vi.mock('next-intl', async () => {
  const actual = await vi.importActual<Intl>('next-intl')
  return {
    ...actual,
    useLocale: () => 'en',
    useTranslations: (namespace: string) =>
      actual.createTranslator({ locale: 'en', messages: en, namespace } as never),
  }
})
vi.mock('next-intl/server', async () => {
  const actual = await vi.importActual<Intl>('next-intl')
  return {
    getTranslations: async (arg: string | { namespace: string }) =>
      actual.createTranslator({
        locale: 'en',
        messages: en,
        namespace: typeof arg === 'string' ? arg : arg.namespace,
      } as never),
    getLocale: async () => 'en',
    setRequestLocale: () => {},
  }
})

const img = (id: string) => ({
  id,
  url: `https://img.test/${id}/960.webp`,
  alt: `alt ${id}`,
  width: 1200,
  height: 1200,
  renditions: {
    '160': { url: `https://img.test/${id}/160.webp`, width: 160, height: 160 },
    '960': { url: `https://img.test/${id}/960.webp`, width: 960, height: 960 },
  },
})
const product = (slug: string, over: Record<string, unknown> = {}) => ({
  id: `id-${slug}`,
  slug,
  title: `Title ${slug}`,
  tags: [],
  hasVariants: false,
  minPrice: 45000,
  maxPrice: 45000,
  compareAtPrice: null,
  inStock: true,
  image: img(slug),
  publishedAt: null,
  ...over,
})

beforeEach(() => vi.clearAllMocks())

/** Resolves a top-level async server component (RTL cannot render those itself). */
async function server(node: unknown): Promise<React.ReactNode> {
  const el = node as { type?: unknown; props?: unknown }
  if (el && typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') {
    return server(await (el.type as (p: unknown) => Promise<unknown>)(el.props))
  }
  return node as React.ReactNode
}

describe('CatalogErrorScreen', () => {
  it('shows the not connected panel with a way to get access', async () => {
    render(await CatalogErrorScreen({ error: { kind: 'not_connected', reason: 'missing_key' } }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('not connected')
    expect(screen.getByRole('link', { name: 'Ask for access' })).toBeInTheDocument()
  })
  it('gives suspended and maintenance their own wording and no retry', async () => {
    render(await CatalogErrorScreen({ error: { kind: 'suspended' } }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('not available')
    expect(screen.queryByRole('link', { name: 'Try again' })).toBeNull()
  })
  it('offers a retry link that reloads the same URL when the API is down', async () => {
    render(await CatalogErrorScreen({ error: { kind: 'unavailable', requestId: 'req-1' } }))
    expect(screen.getByText('Try again')).toHaveAttribute('href', '')
    expect(screen.getByText('Reference: req-1')).toBeInTheDocument()
  })
  it('turns not found into a real 404', async () => {
    await expect(CatalogErrorScreen({ error: { kind: 'not_found' } })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    )
  })
})

describe('StoreImage', () => {
  it('uses renditions, reserves space and is lazy unless it is the first image', () => {
    const { rerender } = render(<StoreImage image={img('a')} sizes="100vw" />)
    const el = screen.getByRole('img')
    expect(el).toHaveAttribute(
      'srcset',
      expect.stringContaining('160w, https://img.test/a/960.webp 960w'),
    )
    expect(el).toHaveAttribute('sizes', '100vw')
    expect(el).toHaveAttribute('width', '1200')
    expect(el).toHaveAttribute('height', '1200')
    expect(el).toHaveAttribute('loading', 'lazy')
    rerender(<StoreImage image={img('a')} sizes="100vw" priority />)
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'eager')
  })
})

describe('ProductPurchase', () => {
  // S/Red in stock, S/Blue sold out, M/Red in stock, M/Blue does not exist.
  const options = [
    {
      id: 'size',
      name: 'Size',
      values: [
        { id: 's', value: 'S' },
        { id: 'm', value: 'M' },
      ],
    },
    {
      id: 'col',
      name: 'Colour',
      values: [
        { id: 'r', value: 'Red' },
        { id: 'b', value: 'Blue' },
      ],
    },
  ]
  const v = (id: string, ids: string[], price: number, inStock: boolean, sku: string) => ({
    id,
    title: id,
    sku,
    price,
    compareAtPrice: null,
    inStock,
    isDefault: false,
    optionValueIds: ids,
    imageId: null,
  })
  const variants = [
    v('v1', ['s', 'r'], 100000, true, 'SKU-1'),
    v('v2', ['s', 'b'], 110000, false, 'SKU-2'),
    v('v3', ['m', 'r'], 150000, true, 'SKU-3'),
  ]
  const setup = () =>
    render(
      <ProductPurchase
        images={[img('a'), img('b')]}
        options={options}
        variants={variants}
        initialVariantId="v1"
        productId="p1"
        productTitle="Pot"
        title={<h1>Pot</h1>}
        description={null}
      />,
    )

  it('shows price, stock and SKU of the chosen variant and updates them', () => {
    const replace = vi.spyOn(window.history, 'replaceState')
    setup()
    expect(screen.getByText('৳1,000')).toBeInTheDocument()
    expect(screen.getByText('SKU SKU-1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'M' }))
    expect(screen.getByText('৳1,500')).toBeInTheDocument()
    expect(screen.getByText('SKU SKU-3')).toBeInTheDocument()
    expect(String(replace.mock.calls.at(-1)?.[2])).toContain('variant=v3')
  })
  it('marks sold out values, and moves the other choice when a combination does not exist', () => {
    setup()
    expect(screen.getByRole('radio', { name: /Blue.*sold out/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'M' }))
    const blue = screen.getByRole('radio', { name: /Blue.*changes the other choice/ })
    expect(blue).not.toHaveAttribute('aria-disabled')
    fireEvent.click(blue)
    expect(screen.getByRole('radio', { name: /Blue/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('SKU SKU-2')).toBeInTheDocument()
  })
  it('shows a sold out variant as sold out', () => {
    setup()
    fireEvent.click(screen.getByRole('radio', { name: /Blue/ }))
    const status = screen.getByText('SKU SKU-2').parentElement as HTMLElement
    expect(within(status).getByText('Sold out')).toBeInTheDocument()
    // And it cannot be added to the cart.
    expect(screen.getByRole('button', { name: 'Sold out' })).toBeDisabled()
  })
  it('moves between values with the arrow keys and has a thumbnail per picture', () => {
    setup()
    const s = screen.getByRole('radio', { name: 'S' })
    fireEvent.keyDown(s, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'M' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getAllByRole('button', { name: /Show picture/ })).toHaveLength(2)
  })
})

describe('ProductListing', () => {
  const props = {
    locale: 'en' as const,
    path: '/shop',
    sorts: ['newest', 'price_asc'] as const,
    defaultSort: 'newest' as const,
  }
  const filters = {
    category: undefined,
    minTaka: undefined,
    maxTaka: undefined,
    inStock: false,
    sort: undefined,
    cursor: undefined,
    q: undefined,
  }

  it('lists products with a next page link and from-prices', async () => {
    api.listProducts.mockResolvedValue(
      ok({
        data: [product('a', { minPrice: 45000, maxPrice: 95000, hasVariants: true }), product('b')],
        pageInfo: { hasMore: true, nextCursor: 'c1' },
      }),
    )
    render(await ProductListing({ ...props, filters }))
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(screen.getByText('From ৳450')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute(
      'href',
      '/en/shop?cursor=c1',
    )
    expect(screen.queryByRole('link', { name: 'Back to the first page' })).toBeNull()
  })
  it('shows an empty state and a way to clear filters', async () => {
    api.listProducts.mockResolvedValue(
      ok({ data: [], pageInfo: { hasMore: false, nextCursor: null } }),
    )
    render(await ProductListing({ ...props, filters: { ...filters, inStock: true } }))
    expect(screen.getByText('No products match')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Clear filters' }).length).toBeGreaterThan(0)
  })
  it('falls back to the first page when the cursor is rejected', async () => {
    api.listProducts
      .mockResolvedValueOnce(fail({ kind: 'bad_request' }))
      .mockResolvedValueOnce(
        ok({ data: [product('a')], pageInfo: { hasMore: false, nextCursor: null } }),
      )
    render(await ProductListing({ ...props, filters: { ...filters, cursor: 'bad' } }))
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(api.listProducts.mock.calls[1]?.[0]).not.toHaveProperty('cursor')
  })
  it('shows the error screen when the API is down', async () => {
    api.listProducts.mockResolvedValue(fail({ kind: 'unavailable', requestId: undefined }))
    render(await server(await ProductListing({ ...props, filters })))
    expect(screen.getByText('Try again')).toBeInTheDocument()
  })
})

describe('Pagination', () => {
  it('offers next and back to start as plain links', () => {
    render(<Pagination nextHref="/shop?cursor=x" startHref="/shop" />)
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute(
      'href',
      '/en/shop?cursor=x',
    )
    expect(screen.getByRole('link', { name: 'Back to the first page' })).toHaveAttribute(
      'href',
      '/en/shop',
    )
  })
  it('renders nothing on a single page', () => {
    const { container } = render(<Pagination nextHref={null} startHref={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('HomePage', () => {
  const info = {
    name: 'Shop',
    tagline: 'Made by hand',
    description: 'About',
    translations: {},
    banner: null,
  }
  const run = async () =>
    render(await server(await HomePage({ params: Promise.resolve({ locale: 'en' }) })))

  it('shows the tagline, collections and new arrivals, and skips a missing collection', async () => {
    api.getStoreInfo.mockResolvedValue(ok(info))
    api.getCategories.mockResolvedValue(
      ok([{ slug: 'clay', name: 'Clay', translations: {}, children: [] }]),
    )
    api.listProducts.mockResolvedValue(
      ok({ data: [product('n1')], pageInfo: { hasMore: false, nextCursor: null } }),
    )
    api.getCollection.mockImplementation(async (slug: string) =>
      slug === 'featured'
        ? ok({ title: 'Featured', description: null, products: { data: [product('f1')] } })
        : fail({ kind: 'not_found' }),
    )
    await run()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Made by hand')
    expect(screen.getByRole('heading', { name: 'Featured' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'New arrivals' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Clay' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Gift ideas' })).toBeNull()
  })
  it('shows the not connected panel without a key', async () => {
    api.getStoreInfo.mockResolvedValue(fail({ kind: 'not_connected', reason: 'missing_key' }))
    api.getCategories.mockResolvedValue(fail({ kind: 'not_connected', reason: 'missing_key' }))
    api.listProducts.mockResolvedValue(fail({ kind: 'not_connected', reason: 'missing_key' }))
    api.getCollection.mockResolvedValue(fail({ kind: 'not_connected', reason: 'missing_key' }))
    await run()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('not connected')
  })
})
