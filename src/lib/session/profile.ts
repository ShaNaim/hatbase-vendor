import { z } from 'zod'

const store = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  liveModeStatus: z.enum(['not_requested', 'requested', 'approved', 'rejected']),
  role: z.object({ key: z.string(), name: z.string() }),
})

/** What the shell shows. Deliberately has no tokens. */
export const profileSchema = z.object({
  staff: z.object({ id: z.string(), name: z.string(), email: z.string() }),
  store,
  stores: z.array(store).max(20),
})
export type Profile = z.infer<typeof profileSchema>

/** The part of the API's login/refresh answer that goes into the profile cookie. */
export function profileFromAuth(auth: {
  staff: { id: string; name: string; email: string }
  store: Profile['store']
  stores: Profile['store'][]
}): Profile {
  const pick = (s: Profile['store']) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    liveModeStatus: s.liveModeStatus,
    role: { key: s.role.key, name: s.role.name },
  })
  return {
    staff: { id: auth.staff.id, name: auth.staff.name, email: auth.staff.email },
    store: pick(auth.store),
    stores: auth.stores.slice(0, 20).map(pick),
  }
}

/** Browsers drop a cookie above about 4096 bytes, name and attributes included. */
const MAX_ENCODED = 3500
const clip = (text: string, max: number) => Array.from(text).slice(0, max).join('')

/**
 * The profile cookie's value, kept under the browser's limit: a Bengali letter
 * is nine bytes once encoded, and a dropped cookie would mean signing in forever.
 * The other stores go first, then long names are shortened.
 */
export function profileCookieValue(profile: Profile): string {
  const fits = (p: Profile) => encodeURIComponent(JSON.stringify(p)).length <= MAX_ENCODED
  let p = profile
  while (!fits(p) && p.stores.length > 0) p = { ...p, stores: p.stores.slice(0, -1) }
  if (!fits(p))
    p = {
      ...p,
      staff: { ...p.staff, name: clip(p.staff.name, 40) },
      store: {
        ...p.store,
        name: clip(p.store.name, 60),
        role: { ...p.store.role, name: clip(p.store.role.name, 40) },
      },
    }
  return JSON.stringify(p)
}

export function parseProfile(raw: string | undefined): Profile | null {
  if (!raw) return null
  try {
    const parsed = profileSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
