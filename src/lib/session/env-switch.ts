export type LiveModeStatus = 'not_requested' | 'requested' | 'approved' | 'rejected'

const WHY: Record<LiveModeStatus, string> = {
  not_requested: 'Live mode has not been requested for this store yet.',
  requested: 'Live mode has been requested and is waiting for approval.',
  approved: '',
  rejected: 'The live mode request was rejected. Contact Haatbase support.',
}

/** Why live is unavailable, or null when it is allowed. For the switch UI. */
export function liveUnavailableReason(status: string | undefined): string | null {
  if (status === 'approved') return null
  return (status && WHY[status as LiveModeStatus]) || 'Live mode is not available for this store.'
}

/** Test is always allowed; live only when the store's `liveModeStatus` is `approved`. */
export function evaluateEnvSwitch(
  requested: 'test' | 'live',
  status: string | undefined,
): { ok: true } | { ok: false; code: 'LIVE_MODE_NOT_APPROVED'; message: string } {
  if (requested === 'test') return { ok: true }
  const reason = liveUnavailableReason(status)
  return reason === null
    ? { ok: true }
    : { ok: false, code: 'LIVE_MODE_NOT_APPROVED', message: reason }
}
