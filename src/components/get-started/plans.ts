import { createAnonymousClient } from '@/lib/haatbase/public'
import { unwrap } from '@/lib/haatbase/errors'

export type PlanChoice = {
  slug: string
  name: string
  description: string | null
  badge: string | null
  trialDays: number
  monthlyPrice: number | null
}

/** Growth is the plan the demo needs (see docs/PLAN.md), so it is the default when published. */
export const DEFAULT_PLAN = 'growth'

export function defaultPlanSlug(plans: readonly PlanChoice[]): string {
  return plans.some((p) => p.slug === DEFAULT_PLAN) ? DEFAULT_PLAN : ''
}

type PlansResponse = {
  plans: {
    slug: string
    name: string
    description: string | null
    badge: string | null
    trialDays: number
    prices: { interval: string; currency: string; amount: number }[]
  }[]
}

export function toPlanChoices(data: PlansResponse): PlanChoice[] {
  return data.plans.map((p) => ({
    slug: p.slug,
    name: p.name,
    description: p.description,
    badge: p.badge,
    trialDays: p.trialDays,
    monthlyPrice:
      p.prices.find((x) => x.interval === 'month' && x.currency === 'BDT')?.amount ?? null,
  }))
}

/** Returns null when the plans cannot be loaded; the form then works without a plan. */
export async function loadPlans(client = createAnonymousClient()): Promise<PlanChoice[] | null> {
  try {
    const { data } = await unwrap(client.GET('/v1/public/plans'))
    return toPlanChoices(data)
  } catch {
    return null
  }
}
