/**
 * Full page navigation. Used after the session cookies change (sign in, sign
 * out, mode switch), where a client-side transition could show a cached page
 * of the other state. A module of its own so tests can replace it.
 */
export function navigate(path: string): void {
  window.location.assign(path)
}

export function reload(): void {
  window.location.reload()
}
