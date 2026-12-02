import { HaatbaseError } from '@/lib/haatbase/errors'
import type { StoreApi } from './api'
import type { TokenStore } from './token-store'
import type { Cart } from './types'

/** The shopper's cart no longer exists (spent, expired or unknown token) and the token was dropped. */
export class CartGoneError extends Error {
  constructor() {
    super('The cart is gone')
    this.name = 'CartGoneError'
  }
}

export type CartApi = Pick<
  StoreApi,
  | 'createCart'
  | 'getCart'
  | 'addItem'
  | 'updateItem'
  | 'removeItem'
  | 'applyCoupon'
  | 'removeCoupon'
>

export type Deps = {
  api: CartApi
  tokens: TokenStore
  /** Cross-tab mutual exclusion for creating the cart (Web Locks); default runs at once. */
  lock?: <T>(name: string, run: () => Promise<T>) => Promise<T>
}

const isGone = (e: unknown) => e instanceof HaatbaseError && e.code === 'CART_NOT_FOUND'

/**
 * Everything that changes the cart goes through here, one request at a time, so the
 * answers arrive in the order they were asked and the last one is the truth.
 *
 *  - No request at all until the shopper adds something: `read()` without a token is null.
 *  - The cart is created lazily on the first add, once, even for many clicks or tabs.
 *  - A token the API no longer knows is dropped; an add then starts a fresh cart and goes
 *    through, so the click is not lost.
 *  - Quantity changes on one line collapse into the latest wanted value.
 */
export class CartController {
  private creating: Promise<string> | null = null
  private chain: Promise<unknown> = Promise.resolve()
  private latest = new Map<string, number>()
  private running = new Map<string, Promise<Cart>>()

  constructor(private readonly deps: Deps) {}

  hasToken(): boolean {
    return this.deps.tokens.get() !== null
  }

  /** The current cart, or null when there is none (never asked the API without a token). */
  async read(): Promise<Cart | null> {
    const token = this.deps.tokens.get()
    if (!token) return null
    try {
      const cart = await this.deps.api.getCart(token)
      if (cart.status !== 'active') {
        this.dropToken(token)
        return null
      }
      return cart
    } catch (error) {
      if (isGone(error)) {
        this.dropToken(token)
        return null
      }
      throw error
    }
  }

  add(variantId: string, quantity: number): Promise<Cart> {
    return this.enqueue(async () => {
      for (let attempt = 0; ; attempt++) {
        const token = await this.ensureToken()
        try {
          return await this.deps.api.addItem(token, variantId, quantity)
        } catch (error) {
          if (isGone(error) && attempt === 0) {
            this.dropToken(token)
            continue
          }
          throw error
        }
      }
    })
  }

  /** Sets a line's quantity. Calls while one is running collapse into the newest value. */
  setQuantity(lineId: string, quantity: number): Promise<Cart> {
    this.latest.set(lineId, quantity)
    const running = this.running.get(lineId)
    if (running) return running
    const job = this.enqueue(async () => {
      let cart: Cart | undefined
      try {
        while (this.latest.has(lineId)) {
          const wanted = this.latest.get(lineId) as number
          this.latest.delete(lineId)
          cart = await this.withToken((token) => this.deps.api.updateItem(token, lineId, wanted))
        }
      } finally {
        this.latest.delete(lineId)
        this.running.delete(lineId)
      }
      return cart as Cart
    })
    this.running.set(lineId, job)
    return job
  }

  remove(lineId: string): Promise<Cart> {
    this.latest.delete(lineId)
    return this.enqueue(() => this.withToken((t) => this.deps.api.removeItem(t, lineId)))
  }

  applyCoupon(code: string): Promise<Cart> {
    return this.enqueue(() => this.withToken((t) => this.deps.api.applyCoupon(t, code)))
  }

  removeCoupon(): Promise<Cart> {
    return this.enqueue(() => this.withToken((t) => this.deps.api.removeCoupon(t)))
  }

  private dropToken(seen: string) {
    // Only drop the token we saw fail: another tab may have stored a new one meanwhile.
    if (this.deps.tokens.get() === seen) this.deps.tokens.clear()
  }

  private async withToken<T>(run: (token: string) => Promise<T>): Promise<T> {
    const token = this.deps.tokens.get()
    if (!token) throw new CartGoneError()
    try {
      return await run(token)
    } catch (error) {
      if (isGone(error)) {
        this.dropToken(token)
        throw new CartGoneError()
      }
      throw error
    }
  }

  private ensureToken(): Promise<string> {
    const have = this.deps.tokens.get()
    if (have) return Promise.resolve(have)
    if (!this.creating) {
      const lock = this.deps.lock ?? ((_name, run) => run())
      this.creating = lock('haatbase-cart-create', async () => {
        // Another tab may have created it while we waited for the lock.
        const again = this.deps.tokens.get()
        if (again) return again
        const { token } = await this.deps.api.createCart()
        this.deps.tokens.set(token)
        return token
      }).finally(() => {
        this.creating = null
      })
    }
    return this.creating
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const result = this.chain.then(job, job)
    this.chain = result.catch(() => undefined)
    return result
  }
}

/** Web Locks where the browser has them. */
export function browserLock(): Deps['lock'] {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return (name, run) => navigator.locks.request(name, run)
  }
  return undefined
}
