import { describe, expect, it } from 'vitest'
import {
  dayEnd,
  dayStart,
  isSiteKey,
  keyCreateSchema,
  keyEditValues,
  looksLocal,
  parseOrigins,
  splitSecret,
  suppressionText,
  toKeyCreateBody,
  toKeyPatchBody,
  toWebhookCreateBody,
  toWebhookPatchBody,
  webhookSchema,
  webhookValues,
} from './developers'
import type { ApiKey, Webhook } from './types'

const pub: ApiKey = {
  id: 'k1',
  type: 'publishable',
  env: 'test',
  name: 'Browser',
  prefix: 'pk_test_ab',
  scopes: null,
  allowedOrigins: ['https://shop.example.com'],
  status: 'active',
  expiresAt: null,
  lastUsedAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  key: 'pk_test_abcdef',
}
const sec: ApiKey = {
  ...pub,
  id: 'k2',
  type: 'secret',
  scopes: ['products:read', 'orders:read'],
  allowedOrigins: [],
}
delete sec.key

const hook: Webhook = {
  id: 'w1',
  url: 'https://example.com/hook',
  description: null,
  events: ['product.updated', 'stock.low'],
  status: 'enabled',
  consecutiveFailures: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

describe('splitSecret', () => {
  it('takes the secret out of the answer and leaves the rest', () => {
    const { secret, rest } = splitSecret(
      { id: 'a', name: 'x', plainKey: 'sk_test_ONCE' },
      'plainKey',
    )
    expect(secret).toBe('sk_test_ONCE')
    expect(rest).toEqual({ id: 'a', name: 'x' })
    expect(JSON.stringify(rest)).not.toContain('ONCE')
  })
})

describe('parseOrigins', () => {
  it('takes lines or commas, lowercases, drops repeats and a trailing slash', () => {
    expect(
      parseOrigins('https://Shop.example.com/\nhttp://localhost:3000, https://shop.example.com')
        .origins,
    ).toEqual(['https://shop.example.com', 'http://localhost:3000'])
    expect(parseOrigins('https://*.example.com').origins).toEqual(['https://*.example.com'])
    expect(parseOrigins('').origins).toEqual([])
  })
  it('refuses a path, a missing scheme and other schemes, by naming the entry', () => {
    for (const bad of [
      'shop.example.com',
      'https://shop.example.com/path',
      'ftp://x.com',
      'https://',
      'https://a b.com',
    ])
      expect(parseOrigins(bad).error, bad).toContain('is not an origin')
  })
  it('allows at most 20', () => {
    const many = Array.from({ length: 21 }, (_, i) => `https://s${i}.example.com`).join('\n')
    expect(parseOrigins(many).error).toMatch(/at most 20/)
  })
})

describe('key forms', () => {
  it('needs a name, scopes for a secret key and good origins for a publishable one', () => {
    const base = { name: 'k', type: 'secret', env: 'test', scopes: [], origins: '' } as const
    expect(keyCreateSchema.safeParse(base).error?.issues[0]?.path).toEqual(['scopes'])
    expect(keyCreateSchema.safeParse({ ...base, name: ' ', scopes: ['orders:read'] }).success).toBe(
      false,
    )
    expect(
      keyCreateSchema.safeParse({ ...base, type: 'publishable', origins: 'nope' }).error?.issues[0]
        ?.path,
    ).toEqual(['origins'])
    expect(
      keyCreateSchema.safeParse({ ...base, type: 'publishable', origins: 'https://a.example.com' })
        .success,
    ).toBe(true)
  })
  it('sends scopes only for a secret key and origins only for a publishable one', () => {
    expect(
      toKeyCreateBody({
        name: ' e2e ',
        type: 'publishable',
        env: 'test',
        scopes: ['x'],
        origins: 'https://a.example.com',
      }),
    ).toEqual({
      type: 'publishable',
      env: 'test',
      name: 'e2e',
      allowedOrigins: ['https://a.example.com'],
    })
    expect(
      toKeyCreateBody({
        name: 's',
        type: 'secret',
        env: 'test',
        scopes: ['orders:read'],
        origins: 'https://a.example.com',
      }),
    ).toEqual({ type: 'secret', env: 'test', name: 's', scopes: ['orders:read'] })
  })
  it('patches only what changed, and nothing when nothing did', () => {
    expect(toKeyPatchBody(pub, keyEditValues(pub))).toBeNull()
    expect(
      toKeyPatchBody(pub, { ...keyEditValues(pub), name: 'New', origins: 'https://a.example.com' }),
    ).toEqual({
      name: 'New',
      allowedOrigins: ['https://a.example.com'],
    })
    expect(toKeyPatchBody(sec, keyEditValues(sec))).toBeNull()
    expect(toKeyPatchBody(sec, { ...keyEditValues(sec), scopes: ['orders:read'] })).toEqual({
      scopes: ['orders:read'],
    })
    // A key with no scope list starts with every box ticked: untouched, it sends nothing.
    expect(
      toKeyPatchBody({ ...sec, scopes: null }, keyEditValues({ ...sec, scopes: null })),
    ).toBeNull()
  })
  it('knows the key this site runs on', () => {
    expect(isSiteKey(pub, 'pk_test_abcdef')).toBe(true)
    expect(isSiteKey(pub, 'pk_test_other')).toBe(false)
    expect(isSiteKey(pub, undefined)).toBe(false)
    expect(isSiteKey(sec, 'pk_test_abcdef')).toBe(false)
  })
})

describe('webhook forms', () => {
  const ok = { url: 'https://example.com/h', description: '', events: ['ping'], enabled: true }
  it('needs a web address and at least one event', () => {
    expect(webhookSchema.safeParse(ok).success).toBe(true)
    // `http` is the API's call: it accepts it outside production, and refuses it in production.
    expect(webhookSchema.safeParse({ ...ok, url: 'http://example.com' }).success).toBe(true)
    expect(webhookSchema.safeParse({ ...ok, url: 'ftp://example.com' }).success).toBe(false)
    expect(webhookSchema.safeParse({ ...ok, url: 'example.com' }).success).toBe(false)
    expect(webhookSchema.safeParse({ ...ok, events: [] }).error?.issues[0]?.message).toBe(
      'Choose at least one event.',
    )
  })
  it('creates with an optional description, and patches only changes', () => {
    expect(toWebhookCreateBody({ ...ok, description: ' mine ' })).toEqual({
      url: 'https://example.com/h',
      events: ['ping'],
      description: 'mine',
    })
    expect(toWebhookPatchBody(hook, webhookValues(hook))).toBeNull()
    expect(
      toWebhookPatchBody(hook, {
        ...webhookValues(hook),
        events: ['stock.low'],
        enabled: false,
        description: 'x',
      }),
    ).toEqual({ events: ['stock.low'], status: 'disabled', description: 'x' })
    expect(
      toWebhookPatchBody(
        { ...hook, description: 'old' },
        { ...webhookValues(hook), description: '' },
      ),
    ).toEqual({
      description: null,
    })
    // An endpoint the API switched off is switched on by ticking the box.
    expect(
      toWebhookPatchBody(
        { ...hook, status: 'auto_disabled' },
        { ...webhookValues(hook), enabled: true },
      ),
    ).toEqual({
      status: 'enabled',
    })
  })
  it('spots a local address', () => {
    for (const u of [
      'http://localhost:3000/x',
      'https://127.0.0.1/h',
      'https://192.168.1.4/h',
      'https://10.0.0.2',
      'https://db.internal/h',
    ])
      expect(looksLocal(u), u).toBe(true)
    expect(looksLocal('https://example.com/h')).toBe(false)
    expect(looksLocal('not a url')).toBe(false)
  })
})

describe('words and dates', () => {
  it('words the suppression reasons', () => {
    expect(suppressionText('test_mode')).toMatch(/Test mode/)
    expect(suppressionText('quota')).toMatch(/quota/)
    expect(suppressionText('opted_out')).toMatch(/opted out/)
    expect(suppressionText('something_new')).toBe('something_new')
    expect(suppressionText(null)).toBe('')
  })
  it('turns a day into the shop-time bounds the API wants', () => {
    expect(dayStart('2026-12-01')).toBe('2026-12-01T00:00:00.000+06:00')
    expect(dayEnd('2026-12-01')).toBe('2026-12-01T23:59:59.999+06:00')
    expect(dayStart('yesterday')).toBe('')
  })
})
