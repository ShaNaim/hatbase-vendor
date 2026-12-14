import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { isPrerendered, scanBundle } from './check-bundle'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'bundle-'))
  await mkdir(path.join(dir, 'chunks'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

describe('scanBundle', () => {
  it('passes a bundle that only has the bare prefixes', async () => {
    await writeFile(
      path.join(dir, 'chunks', 'a.js'),
      'startsWith("pk_");const p="sk_test_";const q="sk_live_"',
    )
    expect(await scanBundle(dir)).toEqual([])
  })

  it('finds a planted key-shaped string without returning it', async () => {
    const planted = 'sk_test_' + 'a1B2c3D4e5F6g7H8'
    await writeFile(path.join(dir, 'chunks', 'b.js'), `var k="${planted}";`)
    const findings = await scanBundle(dir)
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ reason: 'key-shaped string' })
    expect(JSON.stringify(findings)).not.toContain(planted)
  })

  it('finds a webhook signing secret, but not the bare prefix or the fake e2e one', async () => {
    await writeFile(path.join(dir, 'chunks', 'e.js'), 'startsWith("whsec_")')
    expect(await scanBundle(dir)).toEqual([])
    const planted = 'whsec_' + 'a1B2c3D4e5F6g7H8'
    await writeFile(path.join(dir, 'chunks', 'f.js'), `var s="${planted}";`)
    const findings = await scanBundle(dir)
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ reason: 'webhook secret' })
    expect(JSON.stringify(findings)).not.toContain(planted)
  })

  it('finds a live key too', async () => {
    await writeFile(path.join(dir, 'chunks', 'c.js'), 'x="sk_live_' + 'Zz9Yy8Xx7Ww6"')
    expect(await scanBundle(dir)).toHaveLength(1)
  })

  it('finds the configured secret value even if it is not key-shaped', async () => {
    await writeFile(path.join(dir, 'chunks', 'd.js'), 'x="custom-secret-value-123"')
    const findings = await scanBundle(dir, 'custom-secret-value-123')
    expect(findings.map((f) => f.reason)).toContain('HAATBASE_SECRET_KEY value')
  })

  it('scans prerendered pages but not the server code beside them', async () => {
    const planted = 'sk_test_' + 'a1B2c3D4e5F6g7H8'
    for (const name of ['en.html', 'en.rsc', 'page.js'])
      await writeFile(path.join(dir, name), planted)
    const findings = await scanBundle(dir, undefined, isPrerendered)
    expect(findings.map((f) => path.basename(f.file)).sort()).toEqual(['en.html', 'en.rsc'])
  })
})
