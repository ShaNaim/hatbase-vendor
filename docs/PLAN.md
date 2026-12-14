# Plan: Mati & Moni demo store

Status: **approved 2026-12-02.**

This repo plays an outside vendor. It uses only `/v1/public/*`, `/v1/store/*` and `/v1/admin/*` over HTTP. It never touches the database and never imports from `haatbase-api`. Anything missing or awkward in the API goes in `API_FEEDBACK.md`.

## 1. Stack

| Choice                                            | Notes                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------- |
| Next.js 16 (App Router), React, TypeScript strict | As specified. ISR with cache tags for the storefront.             |
| Tailwind 4, shadcn/ui                             | As specified; same as the console.                                |
| `openapi-typescript` + `openapi-fetch`            | `pnpm gen:api` from a committed snapshot of `/docs/openapi.json`. |
| TanStack Query                                    | Cart and admin tables only. Catalogue pages are server-rendered.  |
| react-hook-form + zod, `next-intl`                | As specified. Locales `en` (default) and `bn`, always in the URL. |
| Vitest, MSW, Playwright                           | Unit tests mock HTTP; e2e runs against the real local API.        |
| pnpm 10, Node 24                                  | Same as the other repos.                                          |

No changes to the specified stack.

## 2. Folder structure

```
src/
  app/
    [locale]/(storefront)/   home, shop, category/[slug], collection/[slug], product/[slug], search,
                             cart, checkout, order/[id], track, pages/[slug], policies/[kind], contact,
                             recover, account/*
    [locale]/get-started/
    admin/                   staff panel, English only, not indexed
    api/                     route handlers (section 4)
    sitemap.ts  robots.ts
  lib/haatbase/
    schema.d.ts              generated
    public.ts                publishable key; safe for browser and server
    store-server.ts          server only: publishable key + customer token
    admin-server.ts          server only: staff token
    secret.ts                server only: secret key (scripts and server jobs)
    errors.ts                one typed error for `{ error: { code, message, details } }`
  lib/session/               cookies, single-flight refresh
  features/                  catalog, cart, checkout, account, admin-*
  components/ui/
  messages/                  en.json, bn.json
scripts/                     request-access.ts, seed-catalog.ts, gen-api.ts, make-images.ts
e2e/  openapi/  docs/
```

Files marked server only import `server-only`, so using one in the browser fails the build. `pnpm build` also fails if any `sk_` key appears in the browser bundle.

## 3. Page map

### Storefront (`/[locale]/…`)

| Page                                              | API                                                       | Rendering                              | Phase |
| ------------------------------------------------- | --------------------------------------------------------- | -------------------------------------- | ----- |
| Home                                              | `store/info`, `collections/:slug`, `products?sort=newest` | ISR                                    | 3     |
| Shop, category, collection                        | `products`, `categories`, `collections/:slug`             | SSR by URL filters; data cached by tag | 3     |
| Product                                           | `products/:slug`, `products/:id/related`                  | ISR                                    | 3     |
| Search                                            | `search`, `products?q=`                                   | SSR                                    | 3     |
| Pages, policies, contact                          | `pages/:slug`, `store/info`                               | ISR                                    | 3     |
| Cart                                              | `cart/*`                                                  | Client                                 | 4     |
| Checkout                                          | `cart/shipping-rates`, `checkout`                         | Client                                 | 4     |
| Order confirmation, COD code                      | `orders/:id`, `confirm`, `confirm/resend`, `payments`     | Dynamic                                | 4     |
| Track order                                       | `orders/track`                                            | Dynamic                                | 4     |
| Recover cart                                      | `cart/recover`                                            | Dynamic                                | 4     |
| Login, register, OTP, reset, verify email         | `auth/*` (see section 4 for which go direct)              | Dynamic                                | 5     |
| Account, addresses, orders, invoice PDF, wishlist | `me/*`, `orders/:id/invoice.pdf`                          | Dynamic                                | 5     |

`store/info.features` decides whether wishlist and other plan features are shown. Maintenance mode and read-only stores get their own screens.

### Store admin (`/admin/…`, staff only)

| Page                                                                                                         | API                                                                                                                                                             | Phase |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Login, store switcher, test/live switch                                                                      | `auth/*`, `live-mode`                                                                                                                                           | 2     |
| Dashboard                                                                                                    | `analytics/summary`, `analytics/sales`, `analytics/top-products` (advanced plans), `orders`, `products?lowStock=true`, `announcements`, `usage`, `entitlements` | 6     |
| Products, editor, options, images, stock, CSV                                                                | `products/*` (options, variants, `media`, `import`, `export`), `inventory/adjust`, `media/*`, `data-jobs/*`                                                     | 6     |
| Categories, collections                                                                                      | `categories/*`, `collections/*`                                                                                                                                 | 6     |
| Orders, refunds, shipments, invoice, manual order                                                            | `orders/*`, `shipping-zones` (read, for the manual order)                                                                                                       | 6     |
| Customers, coupons                                                                                           | `customers/*`, `coupons/*`                                                                                                                                      | 6     |
| Settings: store, branding, policies, pages, shipping, payments, notifications, test recipients, staff, roles | `store`, `pages`, `shipping-*`, `payments/gateways`, `notifications/*`, `email/*`, `whatsapp/*`, `staff`, `roles`                                               | 7     |
| Billing and usage                                                                                            | `billing/*`, `usage`, `entitlements`                                                                                                                            | 7     |
| Developers: keys, webhooks, deliveries, messages, audit                                                      | `api-keys`, `webhooks*`, `messages`, `audit-logs`                                                                                                               | 7     |
| Onboarding checklist, request live mode                                                                      | `onboarding`, `live-mode/request`                                                                                                                               | 7     |

Invite acceptance and staff password reset use the API's hosted `/portal` pages; we link to them.

## 4. Keys and sessions

| Who                      | Credential                      | Kept in                           | Path to the API                                 |
| ------------------------ | ------------------------------- | --------------------------------- | ----------------------------------------------- |
| Anyone browsing          | Publishable key                 | Public env var                    | Server-rendered pages, cached                   |
| Guest cart and checkout  | Publishable key + cart token    | Cart token in browser storage     | **Browser directly to the API**                 |
| Guest's order            | Order token                     | localStorage per order id, 7 days | **Browser directly to the API**                 |
| Logged-in shopper        | Customer access + refresh token | httpOnly cookies, `Path=/`        | Our handlers (`/api/account/*`, `/api/store/*`) |
| Logged-in shopper (hint) | None: a first name only         | Readable cookie `hb_c_hint`       | Scripts only; the server ignores it             |
| Staff                    | Staff access + refresh token    | httpOnly cookies, path-limited    | Our handlers                                    |
| Scripts                  | Secret **test** key             | `.env.local`, server only         | Scripts                                         |

- **Order token, changed in Phase 4:** this row said httpOnly cookie because the API refused `X-Order-Token` in CORS (feedback 1). That is fixed in the API, so guests now go direct: the token is kept in localStorage per order id for 7 days and never put in a URL, log or cookie.
- **Why guests go direct:** the API limits requests by caller IP. If every shopper went through our server they would share one limit, for example 30 new carts per 10 minutes for the whole shop. Logged-in shoppers have to go through our server to keep their tokens out of JavaScript (feedback 2).
- **The secret key is not used at runtime.** The staff panel acts as the signed-in person, so the API's permissions and audit log are accurate.
- **Handlers** forward a fixed list of method + path pairs, never an arbitrary URL. Cookies are `httpOnly`, `SameSite=Lax` and `Secure` in production. Every write also checks the `Origin` header.
- **Staff handler (Phase 6, changed from named targets):** one catch-all, `/admin/api/[...path]`, backed by a rule table (`src/lib/session/staff-rules.ts`) built the same way as the shopper proxy: method + literal parts + `:id` (UUID), a value pattern for every query key a rule lists (an unknown key is dropped, a known key with a bad value is a 400), whether the JSON body is forwarded (256 KB cap, counted in bytes), whether the answer is streamed (invoice PDF), whether `Idempotency-Key` passes. It covers everything Phase 6 needs, including orders, customers and coupons for part B. The login, logout, refresh, env and api-keys-reveal handlers stay as their own routes; the reveal call is not in the table, so the catch-all can never reach it. The browser side is `src/features/admin/client.ts`: a 401 means the session could not be renewed, so the browser goes to `/admin/login?reason=expired&next=<page>`.
- **Media bytes (Phase 6):** the browser PUTs a picture or CSV straight to the presigned URL (no cookies), after asking our handler for it and before telling it `complete`. Local MinIO answers the browser's preflight for our origin, so no server-side upload route was needed; if a deployment's bucket CORS blocked it, the fallback would be a size-limited route handler, and the upload code names the failing step (`send`) so the message says so.
- **Storefront refresh after settings writes (Phase 7, part A):** the API sends no webhook for the store profile, pages, policies or branding, and the panel is the same app as the storefront. So a rule in the staff table can carry `revalidates` (areas of `src/lib/session/revalidation.ts`: `store`, `pages`). After a **2xx** answer the handler calls `revalidateTag(tag, { expire: 0 })` for each tag (Next 16's two-argument form, expiring at once; the one-argument form is deprecated). Page reads carry both `pages` and `page:<slug>`, so a changed slug needs no knowledge of the old one. A refused, failed or unreachable write expires nothing. If the panel and the storefront ever run apart, this becomes a webhook (API_FEEDBACK 66).
- **Settings, what is read only (Phase 7, part A):** name, currency, languages, time zone, tax, colours, cash-on-delivery rules and maintenance mode are shown but not editable, because the rehearsal store is shared with the storefront tests and changing them alters live behaviour. Own WhatsApp numbers cannot be connected here: their credentials would pass through this app. The gateway form never echoes credentials and starts empty after every save.
- **Billing, developers and live mode (Phase 7, part B):**
  - _Confirmations only describe:_ `billing.ts` builds what each plan change, cancel, resume, subscribe and add-on action says (money, dates, features lost, from the API's own rules: a trial swaps, a dearer plan starts now with an invoice for the full price, a cheaper or equal one waits for the renewal) and the call it makes. A dialog sends only when its confirm button is pressed. The e2e opens one and closes it; nothing in billing or live mode is submitted against the shared store.
  - _Secrets shown once:_ the mutation hands the `plainKey` or `secret` to the dialog's own state and returns the answer without it, so the query cache never holds it; the dialog cannot be dismissed by Escape or a click outside. The signing secret goes to `HAATBASE_WEBHOOK_SECRET`, server only.
  - _The site's own key:_ the publishable key in the public env is compared with the key list. It is marked, and rotating or revoking it says "this site runs on this key" first. The e2e makes, rotates and revokes only its own publishable keys.
  - _The reveal route stays separate:_ `api-keys/<id>/reveal` is outside the rule table, with its own test-secret-only checks.
  - _Developers:_ its own list of parts like Settings, each shown by its read permission (`api_keys`, `webhooks`, `notifications` for messages, `audit`). The role-permission picker is reused for secret-key scopes. Day filters are Dhaka days sent as `+06:00` date-times, like orders (feedback 60).
  - _Dashboard:_ the setup checklist folds away when complete and the live-mode card words pending, approved and refused; the request needs `store:write` and a confirmation.
- **Admin data layer (Phase 6):** TanStack Query with the mode (`test` or `live`) first in every key, filters kept in the URL (`?status=…&q=…`), cursor pages shown with "Load more", and one `useStaffMutation` that shows a toast for every write. Nothing is updated optimistically: stock, prices and publishing are money and stock, so the screen waits for the API's answer, except that an answer holding the whole product is put straight into the cache.
- **Orders, customers and coupons (Phase 6, part B):**
  - _Status moves:_ the order answer does not list the allowed moves, so `order-logic.ts` copies the API's graph (read from its source, feedback 56) and offers only edges of it, without `expired` and `refunded`. Cancel and return ask first (a reason, and "put the items back in stock" for a return). "Confirm by hand" uses `POST /confirm`, which also settles a cash-on-delivery code that is still waiting, and sends `{}` because the API refuses a call with no body (feedback 55).
  - _Money and refunds:_ the refundable amount is the paid amount minus pending, processing, succeeded and manual refunds, as the API counts it. Amounts are typed as taka and parsed from digits to integer paisa, never above what is left. A cash-on-delivery refund is recorded at once (manual); an online one waits for the gateway, and a failed or stuck one has a retry button. Marking cash as paid sends the full amount only, because the API has no partial collection.
  - _One key per attempt:_ a refund and a phone order reuse the checkout's attempt store (`createAttemptStore`) through `createIdempotentSubmitter`: the key is kept until a definite answer (a 2xx or a 4xx), re-sent after no answer, a 5xx, a 429 or "still running", and bound to a fingerprint of the request. A second press while one is on its way returns the same promise. After an unanswered attempt the form is locked (fields disabled) so a changed amount cannot get a new key and double up, with "Send again" and a way to give up after checking the list.
  - _Guests:_ a guest order has no customer record (`customer.id` null), so the order page says so and the Customers list holds only registered shoppers (feedback 58).
  - _Phone order:_ cash on delivery only (the API's rule), a guest contact, products found by search and variants picked from the product; shipping is a rate from `GET /shipping-zones` (the only added rule, read-only, needs `shipping:read`) or a typed charge. Left out: picking an existing customer (`customerId`), billing address, partial shipments (`items` on a shipment), and a note on "confirm". The panel never works out totals; it shows unit prices and the API prices the order.
  - _Invoice:_ the PDF is fetched through the handler and saved as a file (not opened in a tab), so a 503 or 403 becomes a message instead of a page of JSON.
  - _Filters:_ `createdFrom` and `createdTo` are Dhaka days turned into `+06:00` date-times (feedback 60). `useUrlFilters` now remembers what it last asked for, so two quick changes before the address has caught up both survive.
  - _Coupons:_ percentage is typed as a percent and sent as basis points, fixed and the limits as taka and paisa, dates are Bangladesh time. The form sends the whole coupon on create and update, clearing fields that do not fit the type, because the API validates the merged result. A plan without `coupons.enabled` gets a note instead of the page.
- **Refresh** happens only in route handlers, once at a time per session. The API revokes the whole session when a refresh token is used twice (feedback 3).
- **Guest to customer:** login, register and OTP verification send the guest cart token (from the browser, in the body of our handler, which sets `X-Cart-Token`) so the API merges the carts, then we drop the guest token. If the sign-in fails the token is kept.
- **Shopper session (Phase 5):** cookies `hb_c_at` and `hb_c_rt` are httpOnly, `SameSite=Lax`, `Secure` in production and `Path=/` (the pages and both handler folders need them; the staff cookies keep `Path=/admin` and other names). The staff and the shopper session share one token runner, one single-flight refresh (10 s result cache), one Origin check and one safe-`next` check; only the cookie set and the refresh call differ. The readable hint cookie `hb_c_hint` lets cached catalogue pages stay static: the header's account link is always there and adds the first name once the browser has the hint.
- **Shopper handlers:** `/api/account/login|register|otp/verify|logout|me`, and `/api/store/*`, a proxy with a fixed table of method + path pairs (ids must be UUIDs, only listed query parameters pass, raw paths with encoded slashes or dot segments are refused). `otp/request`, `password/forgot`, `password/reset` and `email/verify` return no tokens, so they go **direct from the browser** to keep the per-IP limits per shopper. A signed-in shopper's cart, checkout and order calls go through the proxy, because the token is httpOnly (this concentrates their limits on our server's IP: API_FEEDBACK 2).
- **Signed-in checkout:** the API gives a customer one live cart behind the JWT (`token: null`), so the cart controller keeps no token and calls the proxy. The idempotency attempt is tied to `member:<cart id>`; attempts and the checkout draft are cleared on every sign-in or sign-out. No order token is kept for a signed-in shopper's order: the session opens it (`/account/orders/[id]` and `/order/[id]`). A guest order link opened while signed in still uses its stored token.
- **Checkout:** one `Idempotency-Key` per attempt, kept until a definite answer arrives, so a double tap or a lost connection cannot place two orders.
- **Webhooks (Phase 7, part B, changed):** `/api/webhooks/haatbase` (Node runtime, dynamic) reads the raw body (at most 1 MB, else 413), checks `Haatbase-Signature: t=<unix>,v1=<hmac>` over `"<t>." + raw body` in constant time against every secret in `HAATBASE_WEBHOOK_SECRET` (server only, `whsec_` prefix, comma-separated so a rotation can overlap; 503 when unset), refuses a timestamp more than 300 s off, and answers any failure with a bare 401. A repeated `Haatbase-Event-Id` is answered 200 and not redone: the list is in memory, bounded and expiring, because expiring a tag twice is harmless. `product.created|updated|deleted` expire `product:<slug>`, `catalog` and the category and collection tags of the slugs in `data` (the admin product carries them); `stock.low` has only ids, so it expires `catalog`; `ping` and every other event do nothing. Only the event type and id are logged. The API refuses local targets and has no dev allowance (feedback 71), so locally the same code is tested with `pnpm webhook:send` (signs with the env secret, never prints it) and in e2e with a fixed fake secret. `pnpm build` fails on a `whsec_` secret in the browser bundle.
- **HTML** from the API is already sanitised; we sanitise it again before rendering.
- **Money** is integer paisa from the API and is only formatted (৳), never recalculated.

## 5. Vendor journey (Phase 2)

1. `/get-started` and `pnpm request-access` submit Mati & Moni's details.
2. Open the verification link in Mailpit.
3. An admin approves it in `haatbase-console`, on the **Growth** plan. The trial plan has no Bengali content, only one webhook, and no WhatsApp messages, so most of the demo would be switched off.
4. Accept the invite, sign in at `/admin`, copy the test keys to `.env.local`.
5. `pnpm seed:catalog`: categories, collections, about 25 products with variants and images, store info, policies, pages, shipping zones, a coupon. Safe to re-run: it matches by slug and skips what exists.
6. Add your phone as a **verified test recipient**. In test mode the API sends codes only to verified recipients, so without this the cash-on-delivery code never arrives.

The journey needs the API **and its worker** running (`pnpm dev` and `pnpm dev:worker`); without the worker no email is sent. README screenshots come from real runs.

## 6. Tests

- **Unit:** webhook signature, cookie and refresh logic, handler allow-list, money and Bengali formatting, cart state, the seed's re-run behaviour.
- **E2E (Phase 8, with smaller checks from Phase 3):** browse, add to cart, cash-on-delivery checkout, code confirmation, then staff mark it shipped. The code is read from Mailpit, as a vendor would in local development.
- **Lighthouse mobile** in Phase 8.

## 7. Phases

As in the spec, 1 to 8, stopping after each. Commit subjects are at most 60 characters, one per logical step, each passing lint, types and its tests.

## 8. Decisions (approved)

| Question                                                   | Decision                                                                                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep "Mati & Moni"?                                        | Yes.                                                                                                                                                                      |
| Deploy publicly?                                           | Not yet. Build the Dockerfile in Phase 8 and decide then; it needs a deployed API first.                                                                                  |
| Real or generated photos?                                  | Generated: simple original illustrations made by a script, so there is nothing to license.                                                                                |
| Fix API problems as they are found?                        | Log all of them. Fix 1 in the API before Phase 4 (one line plus a test), and decide on the rest at each phase.                                                            |
| Shopper tokens in the browser? (Phase 5)                   | Never readable by scripts. A signed-in shopper's cart and checkout therefore go through our server, which the table above did not say for the cart before Phase 5.        |
| Wishlist in Phase 5?                                       | Yes, shown only when `store/info.features["wishlist.enabled"]` is true (the rehearsal store has it).                                                                      |
| Staff tests and the sign-in limit? (Phase 6)               | The staff e2e signs in once per run and keeps the session in `e2e/.auth/staff.json` (git-ignored). The API allows only 5 sign-ins per 15 minutes per email (feedback 50). |
| Orders, refunds and the idempotency key? (Phase 6, part B) | Refunds and phone orders need one. Kept until a definite answer, form locked after no answer (see section 4).                                                             |
| Collection order? (Phase 6)                                | The collection page can set the order, but the API has no read of the current order (feedback 49), so a product list is read in the API's default order first.            |
| Resend the verification email? (Phase 5)                   | Not possible: the API has no endpoint (API_FEEDBACK 41). The profile says so and offers a corrected address, which does send a new email.                                 |
