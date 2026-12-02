// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { LanguageToggle } from './language-toggle'

let locale = 'en'
vi.mock('next-intl', () => ({
  useLocale: () => locale,
  useTranslations: () => (key: string, values?: { language: string }) =>
    key === 'switchTo' ? `Switch to ${values?.language}` : key === 'bn' ? 'বাংলা' : 'English',
}))
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/shop',
  // The real Link prefixes the target locale; mirror that so the test can see it.
  Link: ({ href, locale: to, children, ...rest }: Record<string, unknown>) => (
    <a href={`/${to as string}${href as string}`} {...rest}>
      {children as string}
    </a>
  ),
}))
let search = ''
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search) }))

describe('LanguageToggle', () => {
  it('links to the other language and keeps path and query', () => {
    locale = 'en'
    search = 'q=jute&page=2'
    render(<LanguageToggle />)
    const link = screen.getByRole('link', { name: 'Switch to বাংলা' })
    expect(link).toHaveAttribute('href', '/bn/shop?q=jute&page=2')
    expect(link).toHaveAttribute('lang', 'bn')
  })

  it('goes the other way from Bengali and works without a query', () => {
    locale = 'bn'
    search = ''
    render(<LanguageToggle />)
    expect(screen.getByRole('link', { name: 'Switch to English' })).toHaveAttribute(
      'href',
      '/en/shop',
    )
  })
})
