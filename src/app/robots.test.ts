import robots, { PRIVATE_PAGES } from './robots'

describe('robots.txt', () => {
  it('keeps shopper pages out in both languages', () => {
    const rules = robots().rules
    const disallow = (Array.isArray(rules) ? rules[0] : rules)?.disallow as string[]
    for (const page of PRIVATE_PAGES)
      for (const locale of ['en', 'bn']) expect(disallow).toContain(`/${locale}/${page}`)
    expect(disallow).toEqual(expect.arrayContaining(['/admin', '/api', '/en/search']))
  })
})
