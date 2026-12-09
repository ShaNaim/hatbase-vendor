import { HaatbaseError } from '@/lib/haatbase/errors'
import { CartGoneError } from './controller'

/**
 * What to tell the shopper about a failed call. `key` is a message in the `Errors`
 * namespace; `values` fill its placeholders (money values are named `...Paisa`
 * and formatted by the caller). `kind` helps a screen decide what else to do.
 */
export type ErrorView = {
  key: string
  values?: Record<string, string | number>
  kind: 'input' | 'stock' | 'cart' | 'coupon' | 'limit' | 'network' | 'closed' | 'other'
  /** Seconds to wait before trying again, when the API said so. */
  retryAfter?: number
  /** `lines` of a CART_INVALID / INSUFFICIENT_STOCK checkout answer. */
  lines?: CheckoutLine[]
}

export type CheckoutLine = {
  lineId: string
  variantId: string
  code: string
  message?: string
  available?: number
  from?: number
  to?: number
}

const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined)

function record(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
}

export function linesOf(details: unknown): CheckoutLine[] {
  const lines = record(details).lines
  if (!Array.isArray(lines)) return []
  return lines
    .filter((l): l is Record<string, unknown> => typeof l === 'object' && l !== null)
    .map((l) => ({
      lineId: String(l.lineId ?? ''),
      variantId: String(l.variantId ?? ''),
      code: String(l.code ?? ''),
      ...(typeof l.message === 'string' ? { message: l.message } : {}),
      ...(num(l.available) !== undefined ? { available: num(l.available) as number } : {}),
      ...(num(l.from) !== undefined ? { from: num(l.from) as number } : {}),
      ...(num(l.to) !== undefined ? { to: num(l.to) as number } : {}),
    }))
}

const BY_CODE: Record<string, Pick<ErrorView, 'key' | 'kind'>> = {
  VARIANT_NOT_FOUND: { key: 'variantNotFound', kind: 'other' },
  CART_LINE_LIMIT: { key: 'cartLineLimit', kind: 'limit' },
  CART_NOT_FOUND: { key: 'cartGone', kind: 'cart' },
  CART_TOKEN_REQUIRED: { key: 'cartGone', kind: 'cart' },
  CART_ALREADY_CHECKED_OUT: { key: 'cartAlreadyCheckedOut', kind: 'cart' },
  CART_EMPTY: { key: 'cartEmpty', kind: 'cart' },
  CHECKOUT_PENDING: { key: 'checkoutPending', kind: 'cart' },
  CART_INVALID: { key: 'cartInvalid', kind: 'stock' },
  CONTACT_REQUIRED: { key: 'contactRequired', kind: 'input' },
  PHONE_REQUIRED: { key: 'phoneRequired', kind: 'input' },
  INVALID_DISTRICT: { key: 'invalidDistrict', kind: 'input' },
  SHIPPING_RATE_NOT_AVAILABLE: { key: 'shippingRateNotAvailable', kind: 'input' },
  COD_NOT_AVAILABLE: { key: 'codNotAvailable', kind: 'input' },
  PAYMENT_METHOD_UNAVAILABLE: { key: 'paymentMethodUnavailable', kind: 'input' },
  COUPON_NOT_FOUND: { key: 'couponNotFound', kind: 'coupon' },
  COUPON_NOT_STARTED: { key: 'couponNotStarted', kind: 'coupon' },
  COUPON_EXPIRED: { key: 'couponExpired', kind: 'coupon' },
  COUPON_USAGE_LIMIT: { key: 'couponUsageLimit', kind: 'coupon' },
  COUPON_NOT_APPLICABLE: { key: 'couponNotApplicable', kind: 'coupon' },
  COUPON_MIN_SUBTOTAL: { key: 'couponMinSubtotal', kind: 'coupon' },
  COUPON_CUSTOMER_LIMIT: { key: 'couponCustomerLimit', kind: 'coupon' },
  FEATURE_NOT_IN_PLAN: { key: 'couponsOff', kind: 'coupon' },
  STORE_READ_ONLY: { key: 'storeReadOnly', kind: 'closed' },
  STORE_MAINTENANCE: { key: 'storeMaintenance', kind: 'closed' },
  TENANT_SUSPENDED: { key: 'storeMaintenance', kind: 'closed' },
  PLAN_LIMIT_REACHED: { key: 'planLimit', kind: 'closed' },
  IDEMPOTENCY_IN_PROGRESS: { key: 'idempotencyInProgress', kind: 'network' },
  IDEMPOTENCY_KEY_REUSED: { key: 'idempotencyReused', kind: 'other' },
  OTP_INVALID: { key: 'otpInvalid', kind: 'input' },
  OTP_EXPIRED: { key: 'otpExpired', kind: 'input' },
  OTP_ATTEMPTS_EXCEEDED: { key: 'otpAttempts', kind: 'closed' },
  ORDER_NOT_PENDING: { key: 'orderNotPending', kind: 'other' },
  ORDER_NOT_AWAITING_CONFIRMATION: { key: 'orderNotAwaiting', kind: 'other' },
  ORDER_NOT_FOUND: { key: 'orderNotFound', kind: 'other' },
  ORDER_ACCESS_REQUIRED: { key: 'orderAccessRequired', kind: 'other' },
  ORDER_NOT_ONLINE: { key: 'orderNotOnline', kind: 'other' },
  ORDER_ALREADY_PAID: { key: 'orderAlreadyPaid', kind: 'other' },
  ORDER_EXPIRED: { key: 'orderExpired', kind: 'other' },
  RECOVERY_TOKEN_INVALID: { key: 'recoveryInvalid', kind: 'other' },
  CUSTOMER_LOGIN_REQUIRED: { key: 'recoveryLogin', kind: 'other' },
  PDF_UNAVAILABLE: { key: 'pdfUnavailable', kind: 'other' },
  ORIGIN_NOT_ALLOWED: { key: 'originNotAllowed', kind: 'other' },
  VALIDATION_ERROR: { key: 'validation', kind: 'input' },
  INVALID_CREDENTIALS: { key: 'invalidCredentials', kind: 'input' },
  ACCOUNT_DISABLED: { key: 'accountDisabled', kind: 'closed' },
  EMAIL_TAKEN: { key: 'emailTaken', kind: 'input' },
  PHONE_TAKEN: { key: 'phoneTaken', kind: 'input' },
  CURRENT_PASSWORD_INVALID: { key: 'currentPasswordInvalid', kind: 'input' },
  ADDRESS_LIMIT_REACHED: { key: 'addressLimit', kind: 'limit' },
  SESSION_EXPIRED: { key: 'sessionExpired', kind: 'other' },
  TOKEN_INVALID: { key: 'tokenInvalid', kind: 'input' },
}

/** One place that turns any failure into words (keys) for the shopper. */
export function describeError(error: unknown): ErrorView {
  if (error instanceof CartGoneError) return { key: 'cartGone', kind: 'cart' }
  if (!(error instanceof HaatbaseError)) return { key: 'generic', kind: 'other' }
  const details = record(error.details)

  if (error.status === 0 || error.code === HaatbaseError.NETWORK) {
    return { key: 'network', kind: 'network' }
  }
  if (error.status === 429 || error.code.endsWith('RATE_LIMITED')) {
    const wait = error.retryAfter ?? num(details.retryAfterSeconds)
    return {
      key:
        error.code === 'OTP_ATTEMPTS_EXCEEDED'
          ? 'otpAttempts'
          : wait
            ? 'rateLimitedWait'
            : 'rateLimited',
      kind: error.code === 'OTP_ATTEMPTS_EXCEEDED' ? 'closed' : 'limit',
      ...(wait ? { values: { seconds: wait }, retryAfter: wait } : {}),
    }
  }
  if (error.code === 'INSUFFICIENT_STOCK') {
    const lines = linesOf(error.details)
    const available = num(details.available)
    return {
      key:
        available === 0
          ? 'outOfStock'
          : available !== undefined
            ? 'insufficientStock'
            : 'insufficientStockLines',
      kind: 'stock',
      ...(available !== undefined ? { values: { available } } : {}),
      ...(lines.length ? { lines } : {}),
    }
  }
  if (error.code === 'CART_INVALID') {
    return { key: 'cartInvalid', kind: 'stock', lines: linesOf(error.details) }
  }
  if (error.code === 'QUANTITY_LIMIT') {
    return { key: 'quantityLimit', kind: 'limit', values: { max: num(details.max) ?? 99 } }
  }
  if (error.code === 'COUPON_MIN_SUBTOTAL') {
    const min = num(details.minSubtotal)
    return {
      key: min !== undefined ? 'couponMinSubtotal' : 'couponMinSubtotalNoAmount',
      kind: 'coupon',
      ...(min !== undefined ? { values: { minPaisa: min } } : {}),
    }
  }
  const known = BY_CODE[error.code]
  if (known) return known
  if (error.status >= 500 || error.code === HaatbaseError.NON_JSON)
    return { key: 'server', kind: 'network' }
  return { key: 'generic', kind: 'other' }
}
