import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'

// Next 16 calls this file `proxy.ts` (it was `middleware.ts`).
export default createMiddleware(routing)

export const config = {
  // Everything except the admin area, API routes, Next internals and files with an extension.
  matcher: ['/((?!api|admin|_next|_vercel|.*\\..*).*)'],
}
