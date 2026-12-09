import { z } from 'zod'
import type { Gateway } from './types'

export const gatewaySchema = z.object({
  storeId: z.string().trim().min(1, 'Enter the SSLCommerz store ID.').max(200, 'That is too long.'),
  storePassword: z
    .string()
    .trim()
    .min(1, 'Enter the SSLCommerz store password.')
    .max(200, 'That is too long.'),
  sandbox: z.boolean(),
  status: z.enum(['active', 'disabled']),
})
export type GatewayFormValues = z.infer<typeof gatewaySchema>

/** Credentials are never shown again, so the form starts empty and a save replaces them. */
export const emptyGateway = (g?: Gateway): GatewayFormValues => ({
  storeId: '',
  storePassword: '',
  sandbox: g?.sandbox ?? true,
  status: g?.status ?? 'active',
})

export const toGatewayBody = (v: GatewayFormValues) => ({
  credentials: { storeId: v.storeId.trim(), storePassword: v.storePassword.trim() },
  sandbox: v.sandbox,
  status: v.status,
})

/** The masked credentials the API returns, as label and text (never real values). */
export const maskedCredentials = (g: Gateway): { label: string; value: string }[] =>
  Object.entries(g.credentials ?? {}).map(([label, value]) => ({ label, value: String(value) }))

/** What the shop offers shoppers in the current mode, in words. */
export function paymentMethodsSummary(
  env: 'test' | 'live',
  codEnabled: boolean,
  gateway: Gateway | undefined,
): { label: string; state: string }[] {
  const online =
    env === 'test'
      ? 'Available: the built-in test gateway (no real money moves)'
      : gateway?.status === 'active'
        ? `Available through SSLCommerz${gateway.sandbox ? ' (sandbox)' : ''}`
        : 'Not available: set up SSLCommerz first'
  return [
    { label: 'Cash on delivery', state: codEnabled ? 'Available' : 'Switched off' },
    { label: 'Online payment', state: online },
  ]
}
