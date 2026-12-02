/**
 * The only API calls the staff handlers forward. A handler picks one of these
 * by name; nothing here takes a URL from the browser, so the handlers cannot be
 * used as an open proxy.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const FORWARDABLE = [
  { method: 'GET', pattern: /^\/v1\/admin\/api-keys$/ },
  { method: 'POST', pattern: /^\/v1\/admin\/api-keys\/[0-9a-f-]{36}\/reveal$/i },
] as const

export type ForwardTarget = { method: 'GET' | 'POST'; path: string }

export const targets = {
  listApiKeys: (): ForwardTarget => ({ method: 'GET', path: '/v1/admin/api-keys?limit=100' }),
  revealApiKey: (id: string): ForwardTarget => {
    if (!UUID.test(id)) throw new Error('Not a key id.')
    return { method: 'POST', path: `/v1/admin/api-keys/${id}/reveal` }
  },
}

export function isForwardable(target: ForwardTarget): boolean {
  const path = target.path.split('?')[0] ?? ''
  return FORWARDABLE.some((r) => r.method === target.method && r.pattern.test(path))
}
