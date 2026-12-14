'use client'

import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { HaatbaseError } from '@/lib/haatbase/errors'
import type { StaffEnv } from '@/lib/session/constants'
import { staff } from './client'
import { errorLine } from './errors'
import { ToastProvider, useToast } from './toast'
import type { Entitlement, Me, Permission, UsageAnswer } from './types'

const EnvContext = createContext<StaffEnv>('test')

/** The mode of the signed-in session. Every query key starts with it, so test and live never mix. */
export const useAdminEnv = () => useContext(EnvContext)

/** Retry a failed read once, and never a 4xx: those are answers, not accidents. */
function retry(count: number, error: unknown) {
  if (error instanceof HaatbaseError && error.status >= 400 && error.status < 500) return false
  return count < 1
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry },
      mutations: { retry: false },
    },
  })
}

/** Everything under /admin that talks to the API: queries, status messages and the mode. */
export function AdminProviders({ env, children }: { env: StaffEnv; children: React.ReactNode }) {
  const [client] = useState(makeQueryClient)
  return (
    <EnvContext.Provider value={env}>
      <QueryClientProvider client={client}>
        <ToastProvider>{children}</ToastProvider>
      </QueryClientProvider>
    </EnvContext.Provider>
  )
}

/** Query key: mode first, then the area, then the details. */
export function useKey() {
  const env = useAdminEnv()
  return useCallback((...parts: unknown[]): QueryKey => ['admin', env, ...parts], [env])
}

export function useMe() {
  const key = useKey()
  return useQuery({
    queryKey: key('me'),
    queryFn: async () => (await staff.get<{ data: Me }>('auth/me')).data,
    staleTime: 5 * 60_000,
  })
}

/**
 * What the signed-in member may do. Until `auth/me` has answered, everything is allowed (so a
 * page does not flicker); the API refuses what is not allowed anyway and we show that politely.
 */
export function usePermissions() {
  const { data } = useMe()
  return useMemo(() => {
    const set = new Set<string>(data?.permissions ?? [])
    return { ready: !!data, can: (p: Permission) => !data || set.has(p) }
  }, [data])
}

export function useEntitlements() {
  const key = useKey()
  const query = useQuery({
    queryKey: key('entitlements'),
    queryFn: async () => (await staff.get<{ data: Entitlement[] }>('entitlements')).data,
    staleTime: 5 * 60_000,
  })
  const plan = useMemo(() => {
    const byKey = new Map((query.data ?? []).map((e) => [e.key, e.value]))
    return {
      ready: !!query.data,
      /** A feature flag. Unknown while loading: treated as on, so the API gets the last word. */
      has: (k: string) => (query.data ? byKey.get(k) === true : true),
      value: (k: string) => byKey.get(k),
      analyticsLevel: (byKey.get('analytics.level') as string | undefined) ?? undefined,
    }
  }, [query.data])
  return { ...query, plan }
}

export function useUsage() {
  const key = useKey()
  return useQuery({
    queryKey: key('usage'),
    queryFn: () => staff.get<UsageAnswer>('usage'),
    staleTime: 60_000,
  })
}

/**
 * Filters that live in the page's URL (`?status=active&q=diya`), so a refresh, a back button
 * and a shared link all keep them. `set` merges, drops empty values and uses `replace`, so
 * typing does not fill the history.
 */
export function useUrlFilters<K extends string>(keys: readonly K[]) {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const values = useMemo(
    () => Object.fromEntries(keys.map((k) => [k, params.get(k) ?? ''])) as Record<K, string>,
    [params, keys],
  )
  // Quick changes before the address has caught up (a select, then a date, then the search box)
  // must all survive, so each one starts from the last thing asked for. That is forgotten only
  // when the address reaches it, or moves somewhere this hook never asked for (back button, a
  // link). An address that reaches an EARLIER request is still catching up: keep the latest.
  const asked = useRef<{ latest: string; sent: Set<string> } | null>(null)
  useEffect(() => {
    const now = params.toString()
    const a = asked.current
    if (a && (now === a.latest || !a.sent.has(now))) asked.current = null
  }, [params])
  const set = useCallback(
    (patch: Partial<Record<K, string>>) => {
      const next = new URLSearchParams(asked.current?.latest ?? params.toString())
      for (const [k, v] of Object.entries(patch) as [K, string | undefined][]) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      const qs = next.toString()
      asked.current = { latest: qs, sent: new Set([...(asked.current?.sent ?? []), qs]) }
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [params, pathname, router],
  )
  return [values, set] as const
}

/**
 * A write with a status message. `success` is the toast text; every failure becomes a plain
 * sentence (plan limit, permission, stock) in an error toast. `invalidate` lists the areas to
 * refetch afterwards (matched from the mode, so `['products']` means every product query).
 * Optimistic updates are not done here: only the callers that are safe to undo add them.
 */
export function useStaffMutation<TVars, TData>(options: {
  mutationFn: (vars: TVars) => Promise<TData>
  success?: string | ((data: TData, vars: TVars) => string)
  invalidate?: readonly (readonly unknown[])[]
  onSuccess?: (data: TData, vars: TVars) => void
  onError?: (error: unknown, vars: TVars) => void
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const env = useAdminEnv()
  return useMutation<TData, unknown, TVars>({
    mutationFn: options.mutationFn,
    onSuccess: (data, vars) => {
      if (options.success)
        toast.success(
          typeof options.success === 'function' ? options.success(data, vars) : options.success,
        )
      for (const area of options.invalidate ?? [])
        void queryClient.invalidateQueries({ queryKey: ['admin', env, ...area] })
      options.onSuccess?.(data, vars)
    },
    onError: (error, vars) => {
      if (!(error instanceof HaatbaseError && error.code === 'SESSION_EXPIRED'))
        toast.error(errorLine(error))
      options.onError?.(error, vars)
    },
  })
}
