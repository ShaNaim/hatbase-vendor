import { describe, expect, it } from 'vitest'
import {
  emptyGateway,
  gatewaySchema,
  maskedCredentials,
  paymentMethodsSummary,
  toGatewayBody,
} from './settings-payments'
import type { Gateway } from './types'

const gw = (over: Partial<Gateway> = {}): Gateway => ({
  provider: 'sslcommerz',
  env: 'live',
  sandbox: true,
  status: 'active',
  credentials: { storeId: 'te****23', storePassword: '****' },
  createdAt: 'x',
  updatedAt: 'x',
  ...over,
})

describe('gateway form', () => {
  it('starts empty even when credentials exist, and needs both fields', () => {
    expect(emptyGateway(gw())).toEqual({
      storeId: '',
      storePassword: '',
      sandbox: true,
      status: 'active',
    })
    expect(gatewaySchema.safeParse(emptyGateway()).success).toBe(false)
    expect(
      gatewaySchema.safeParse({ ...emptyGateway(), storeId: 'a', storePassword: ' ' }).success,
    ).toBe(false)
    expect(
      gatewaySchema.safeParse({ ...emptyGateway(), storeId: 'a', storePassword: 'b' }).success,
    ).toBe(true)
  })
  it('sends credentials, sandbox and status', () => {
    expect(
      toGatewayBody({ storeId: ' a ', storePassword: 'b', sandbox: false, status: 'disabled' }),
    ).toEqual({
      credentials: { storeId: 'a', storePassword: 'b' },
      sandbox: false,
      status: 'disabled',
    })
  })
  it('lists the masked values the API gave', () => {
    expect(maskedCredentials(gw())).toEqual([
      { label: 'storeId', value: 'te****23' },
      { label: 'storePassword', value: '****' },
    ])
  })
})

describe('paymentMethodsSummary', () => {
  it('says the test gateway is always used in test mode', () => {
    expect(paymentMethodsSummary('test', true, undefined)[1]?.state).toMatch(
      /built-in test gateway/,
    )
  })
  it('depends on an active gateway in live mode', () => {
    expect(paymentMethodsSummary('live', true, undefined)[1]?.state).toMatch(/Not available/)
    expect(paymentMethodsSummary('live', true, gw({ status: 'disabled' }))[1]?.state).toMatch(
      /Not available/,
    )
    expect(paymentMethodsSummary('live', false, gw())).toEqual([
      { label: 'Cash on delivery', state: 'Switched off' },
      { label: 'Online payment', state: 'Available through SSLCommerz (sandbox)' },
    ])
  })
})
