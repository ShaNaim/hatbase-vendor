import { buildPayload, describeResult, parseCli } from './request-access'

describe('request-access', () => {
  it('uses the made-up Mati & Moni details and Growth by default', () => {
    const p = buildPayload({}, {})
    expect(p).toMatchObject({
      businessName: 'Mati & Moni',
      email: 'owner@matiandmoni.example',
      phone: '+8801700000000',
      planSlug: 'growth',
      expectedProductCount: 25,
    })
  })

  it('takes email and plan from flags, then env', () => {
    expect(buildPayload({ email: 'a@pending.haatbase.local', plan: 'starter' }, {})).toMatchObject({
      email: 'a@pending.haatbase.local',
      planSlug: 'starter',
    })
    expect(
      buildPayload({}, { REQUEST_ACCESS_EMAIL: 'e@x.example', REQUEST_ACCESS_PLAN: 'pro' }),
    ).toMatchObject({ email: 'e@x.example', planSlug: 'pro' })
    expect(buildPayload({ plan: 'none' }, {}).planSlug).toBeUndefined()
  })

  it('rejects a bad email with the shared schema', () => {
    expect(() => buildPayload({ email: 'nope' }, {})).toThrow()
  })

  it('parses flags and rejects unknown ones', () => {
    expect(parseCli(['--email', 'a@b.co', '--plan', 'pro'])).toMatchObject({
      email: 'a@b.co',
      plan: 'pro',
    })
    expect(() => parseCli(['--bogus'])).toThrow()
  })

  it('prints next steps without claiming the address is new', () => {
    const r = describeResult({ status: 'received' }, 'a@b.co')
    expect(r.ok).toBe(true)
    expect(r.lines.join('\n')).toMatch(/Mailpit/)
    expect(r.lines.join('\n')).toMatch(/does not prove the address is new/)
  })
})
