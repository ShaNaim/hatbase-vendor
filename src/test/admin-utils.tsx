import { render } from '@testing-library/react'
import { vi } from 'vitest'
import { AdminProviders } from '@/features/admin/hooks'

export const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }

/** `vi.mock('next/navigation', …)` factory for the admin components. */
export const navigationMock = () => ({
  useRouter: () => router,
  usePathname: () => '/admin/products',
  useSearchParams: () => new URLSearchParams(),
})

export const me = {
  staff: { id: 's', email: 'o@x.example', name: 'Owner', status: 'active', lastLoginAt: null },
  store: {
    id: 'st',
    name: 'Shop',
    slug: 'shop',
    liveModeStatus: 'not_requested',
    role: { key: 'owner', name: 'Owner' },
  },
  role: { key: 'owner', name: 'Owner' },
  permissions: [
    'products:read',
    'products:write',
    'categories:read',
    'categories:write',
    'media:write',
    'analytics:read',
  ],
}

export const entitlements = (flags: Record<string, unknown> = {}) =>
  Object.entries({ 'multi_language.enabled': true, 'bulk_import.enabled': true, ...flags }).map(
    ([key, value]) => ({
      key,
      name: key,
      category: 'x',
      type: 'feature',
      unit: null,
      value,
      source: 'plan',
    }),
  )

export type Call = { method: string; path: string; body: unknown }

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/**
 * Stubs `fetch` for the staff handler: `routes` maps "METHOD path" (path without query) to an answer.
 * `auth/me`, `entitlements` and the category tree have defaults. Returns the recorded calls.
 */
export function mockStaffApi(
  routes: Record<string, (call: Call) => Response | { status?: number; body?: unknown }> = {},
  flags: Record<string, unknown> = {},
) {
  const calls: Call[] = []
  const defaults: typeof routes = {
    'GET /admin/api/auth/me': () => ({ body: { data: me } }),
    'GET /admin/api/entitlements': () => ({ body: { data: entitlements(flags) } }),
    'GET /admin/api/categories': () => ({ body: { data: [] } }),
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost')
      const call: Call = {
        method: init?.method ?? 'GET',
        path: url.pathname,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      }
      calls.push(call)
      const handler =
        routes[`${call.method} ${call.path}`] ?? defaults[`${call.method} ${call.path}`]
      if (!handler)
        return jsonResponse(
          { error: { code: 'NOT_FOUND', message: `no mock for ${call.method} ${call.path}` } },
          404,
        )
      const out = handler(call)
      if (out instanceof Response) return out
      return jsonResponse(out.body ?? {}, out.status ?? 200)
    }),
  )
  return calls
}

export function renderAdmin(ui: React.ReactElement, env: 'test' | 'live' = 'test') {
  return render(<AdminProviders env={env}>{ui}</AdminProviders>)
}
