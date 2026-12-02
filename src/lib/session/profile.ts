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

export function parseProfile(raw: string | undefined): Profile | null {
  if (!raw) return null
  try {
    const parsed = profileSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
