export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Day = (typeof DAYS)[number]
export type Hours = { open: string; close: string } | null | undefined

export type HoursGroup = { from: Day; to: Day; hours: { open: string; close: string } | null }

/** Runs of consecutive days with the same hours (or all closed): Mon-Thu 10:00-19:00, Fri closed. */
export function groupHours(
  businessHours: Partial<Record<string, Hours>> | null | undefined,
): HoursGroup[] {
  if (!businessHours) return []
  const known = DAYS.some((d) => d in businessHours)
  if (!known) return []
  const groups: HoursGroup[] = []
  for (const day of DAYS) {
    const raw = businessHours[day]
    const hours = raw && raw.open && raw.close ? { open: raw.open, close: raw.close } : null
    const last = groups.at(-1)
    const same =
      last &&
      ((last.hours === null && hours === null) ||
        (last.hours && hours && last.hours.open === hours.open && last.hours.close === hours.close))
    if (last && same) last.to = day
    else groups.push({ from: day, to: day, hours })
  }
  return groups
}
