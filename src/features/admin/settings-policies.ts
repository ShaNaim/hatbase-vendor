import { z } from 'zod'
import {
  BN,
  mergeTranslations,
  orNull,
  sameTranslations,
  type Translations,
} from './settings-common'
import type { StorePatch, StoreSettings } from './types'

export const POLICY_KINDS = [
  { key: 'returns', label: 'Returns and refunds' },
  { key: 'shipping', label: 'Shipping and delivery' },
  { key: 'privacy', label: 'Privacy' },
  { key: 'terms', label: 'Terms of service' },
] as const
export type PolicyKey = (typeof POLICY_KINDS)[number]['key']

const html = (label: string) =>
  z.string().max(50_000, `${label} can have at most 50,000 characters.`)

export const policiesSchema = z.object({
  returns: html('This policy'),
  shipping: html('This policy'),
  privacy: html('This policy'),
  terms: html('This policy'),
  bnReturns: html('This policy'),
  bnShipping: html('This policy'),
  bnPrivacy: html('This policy'),
  bnTerms: html('This policy'),
})
export type PoliciesFormValues = z.infer<typeof policiesSchema>

const bnKey = (k: PolicyKey) => `bn${k[0]!.toUpperCase()}${k.slice(1)}` as keyof PoliciesFormValues
export const bnField = bnKey

export function policiesFormValues(s: StoreSettings): PoliciesFormValues {
  const p = s.policies as Partial<Record<PolicyKey, string | null>>
  const t = (k: PolicyKey) => s.translations?.[BN]?.[`policies.${k}`] ?? ''
  return {
    returns: p.returns ?? '',
    shipping: p.shipping ?? '',
    privacy: p.privacy ?? '',
    terms: p.terms ?? '',
    bnReturns: t('returns'),
    bnShipping: t('shipping'),
    bnPrivacy: t('privacy'),
    bnTerms: t('terms'),
  }
}

/** Whole `policies` section (it replaces the stored one), plus merged translations when changed. */
export function toPoliciesPatch(
  v: PoliciesFormValues,
  current: StoreSettings,
  options: { translate: boolean },
): StorePatch {
  const patch: StorePatch = {
    policies: {
      returns: orNull(v.returns),
      shipping: orNull(v.shipping),
      privacy: orNull(v.privacy),
      terms: orNull(v.terms),
    },
  }
  if (options.translate) {
    const next: Translations = mergeTranslations(
      current.translations,
      BN,
      Object.fromEntries(POLICY_KINDS.map((k) => [`policies.${k.key}`, v[bnKey(k.key)]])),
    )
    if (!sameTranslations(next, mergeTranslations(current.translations, BN, {})))
      patch.translations = next
  }
  return patch
}
