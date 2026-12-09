import {
  createAttemptStore,
  isUncertain,
  stableStringify,
  type AttemptStore,
} from '@/features/checkout/idempotency'
import { HaatbaseError } from '@/lib/haatbase/errors'

/**
 * What happened to a write that must not run twice (a refund, a manual order):
 *  - `done`: the API answered; the key is spent.
 *  - `rejected`: a definite "no" (a 4xx); nothing was created and the key is spent.
 *  - `uncertain`: no answer, a 5xx, a 429 or "still running". The same request may have run.
 *    The key is KEPT, so pressing again sends the same key and the API replays or runs it once.
 */
export type SubmitOutcome<T> =
  | { kind: 'done'; result: T }
  | { kind: 'rejected'; error: HaatbaseError }
  | { kind: 'uncertain'; error: unknown }

type Deps<TBody, TResult> = {
  attempts: AttemptStore
  send: (key: string, body: TBody) => Promise<TResult>
}

/**
 * One `Idempotency-Key` per attempt, kept until a definite answer (the storefront's checkout
 * uses the same store and the same rules). The key is bound to a fingerprint of the body, so a
 * changed amount or cart gets a new key (the API would answer IDEMPOTENCY_KEY_REUSED otherwise),
 * and a second call while one is on its way returns that same promise: a double click sends one
 * request.
 */
export function createIdempotentSubmitter<TBody, TResult>(deps: Deps<TBody, TResult>) {
  let inflight: { fingerprint: string; promise: Promise<SubmitOutcome<TResult>> } | null = null

  async function run(
    fingerprint: string,
    body: TBody,
    scope: string,
  ): Promise<SubmitOutcome<TResult>> {
    // The body is stored with the key, so after a reload the very same request can be sent again.
    const attempt = deps.attempts.begin(fingerprint, { body, cartToken: scope })
    try {
      const result = await deps.send(attempt.key, body)
      deps.attempts.finish()
      return { kind: 'done', result }
    } catch (error) {
      if (error instanceof HaatbaseError && !isUncertain(error)) {
        deps.attempts.finish()
        return { kind: 'rejected', error }
      }
      return { kind: 'uncertain', error }
    }
  }

  function submit(body: TBody, scope = ''): Promise<SubmitOutcome<TResult>> {
    const fingerprint = stableStringify({ scope, body })
    if (inflight && inflight.fingerprint === fingerprint) return inflight.promise
    const promise = run(fingerprint, body, scope).finally(() => {
      if (inflight?.promise === promise) inflight = null
    })
    inflight = { fingerprint, promise }
    return promise
  }

  /** The unanswered request kept from an earlier attempt (this page or one before a reload). */
  function stored(): { body: TBody; scope: string } | null {
    const request = deps.attempts.current()?.request
    return request ? { body: request.body as TBody, scope: request.cartToken } : null
  }

  return {
    submit,
    stored,
    /**
     * Sends the stored request again, exactly as it was, with its key: the API replays it or runs
     * it once. Null when nothing is stored.
     */
    resend(): Promise<SubmitOutcome<TResult>> | null {
      const s = stored()
      return s ? submit(s.body, s.scope) : null
    },
    /** Is an earlier attempt still unanswered (a reload, a lost connection)? */
    hasUnanswered: () => deps.attempts.current() !== null,
    /** Give the stored attempt up (staff chose to start over). */
    discard: () => deps.attempts.finish(),
  }
}

/** The attempt store for one thing in one mode, such as `refund.test.<order id>`. */
export const attemptsFor = (slot: string): AttemptStore => createAttemptStore(`admin.${slot}`)
