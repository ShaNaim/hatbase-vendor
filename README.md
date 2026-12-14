# Mati & Moni demo store

A storefront and store admin for a fictional Bangladeshi brand (handmade clay, jute and nakshi kantha home goods), built as an outside vendor on the Haatbase API. It uses only the public HTTP API, so it is both a reference for future vendors and an end-to-end test of the platform.

It is a Next.js 16 app with a shop in English and Bengali, a cart and checkout (cash on delivery with a WhatsApp code, or online payment), customer accounts, a store admin for staff, and a receiver for Haatbase webhooks.

- `docs/PLAN.md` is the plan.
- `docs/LIGHTHOUSE.md` has the mobile Lighthouse scores.
- `API_FEEDBACK.md` lists the problems found in the API (see "API feedback" below).

## Contents

- [Quick start](#quick-start)
- [The vendor journey](#the-vendor-journey)
- [The storefront](#the-storefront)
- [The store admin](#the-store-admin)
- [Scripts](#scripts)
- [Environment](#environment)
- [Testing](#testing)
- [Docker](#docker)
- [Project layout](#project-layout)
- [API feedback](#api-feedback)

## Quick start

Needs Node 24 and pnpm 10.

```sh
pnpm install
cp .env.example .env.local   # optional: the app builds and runs without it
pnpm dev                     # http://localhost:3000, redirects to /en
```

Without a publishable key the home page says the store is not connected yet, and links to the access request form.

The secret key (`HAATBASE_SECRET_KEY`) is used only by scripts; the running site never reads it. The one time a secret appears in a browser is when the signed-in owner clicks **Reveal** on their own test key on `/admin/developers`.

## The vendor journey

This is what a future vendor does, in order. Every step below was run for real against a local Haatbase (the screenshots are from that run, with a rehearsal applicant). You need the Haatbase **API and its worker** running (`pnpm dev` and `pnpm dev:worker` in `haatbase-api`; without the worker no email is sent and no image is processed) and Mailpit (the local mail catcher) at <http://localhost:8025>.

### 1. Ask for access

Open <http://localhost:3000/en/get-started> (or `/bn/get-started`) and fill in the form. Growth is preselected: the trial plan has no Bengali content, only one webhook and no WhatsApp messages, so most of the demo would be switched off. The form sends the request straight from your browser to the API (the API limits requests per IP, 5 an hour, so it is not proxied).

![The get-started form](docs/screenshots/01-get-started-form.webp)

The answer is always "received", whether or not the address applied before, so check your email.

![Request received](docs/screenshots/02-get-started-success.webp)

Prefer a terminal? `pnpm request-access` sends Mati & Moni's made-up details. Use `--email` and `--plan` (or `REQUEST_ACCESS_EMAIL` and `REQUEST_ACCESS_PLAN`) to change them, and `--help` for the rest.

### 2. Confirm your email

Open Mailpit, open "Confirm your email to continue", and press the link, then the button on the page it opens.

![The verification email in Mailpit](docs/screenshots/03-mailpit-verification-email.webp)

### 3. A Haatbase admin approves the request

In `haatbase-console` an admin opens the request and approves it, choosing the Growth plan.

![The request in the console](docs/screenshots/04-console-request.webp)
![Approving on Growth](docs/screenshots/05-console-approve.webp)

### 4. Accept the invite and sign in

The owner gets an invite email. Its link opens a page hosted by the API where you set a password (the "Your name" field is optional and cannot be changed later).

![The invite email](docs/screenshots/06-mailpit-invite-email.webp)

Then sign in at <http://localhost:3000/admin>. Cookies are httpOnly and the tokens never reach the page.

![Admin sign-in](docs/screenshots/07-admin-login.webp)
![The admin start page](docs/screenshots/08-admin-home.webp)

### 5. Copy the test keys

Open **Developers**. The publishable key is shown in full; the secret key is masked until you press **Reveal**. Copy both as `.env.local` lines. (In this screenshot the publishable key is blurred and the secret key is still masked.)

![The Developers page](docs/screenshots/09-admin-developers.webp)

```sh
# .env.local
NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY=pk_test_...
HAATBASE_SECRET_KEY=sk_test_...
```

### 6. Seed the catalogue

```sh
pnpm seed:catalog
```

It draws the images (nothing is downloaded), then creates 12 categories, 4 collections, 25 products with variants and pictures (English and Bengali), store settings, About and FAQ pages, shipping zones for inside and outside Dhaka, and a coupon, all in the test environment. It refuses any key that does not start with `sk_test_`. Run it again whenever you like: it matches by slug, code or name, finishes half-done products, fills only store sections that are still empty (`--force` overwrites them), and the second run creates nothing. A plan limit or a missing plan feature is explained and the rest continues. It needs the API worker for the images.

![Seed output](docs/screenshots/10-seed-output.webp)

### 7. Add a free test recipient

In test mode the API sends customer messages (the cash-on-delivery code, order emails) only to staff and to verified test recipients. Without one, checkout looks fine and nothing arrives (API_FEEDBACK 11).

```sh
pnpm test-recipient add --email you@example.com      # a 6-digit code is sent (Mailpit locally)
pnpm test-recipient verify --email you@example.com --code 123456
pnpm test-recipient add --whatsapp +8801712345678     # the same for WhatsApp
```

### 8. Let the browser come back from payment (optional)

The API sends a shopper back from a payment page only to a site listed in the publishable key's **allowed origins** (API_FEEDBACK 32). Add `http://localhost:3000` (and `http://localhost:3101` for e2e) to that key in the admin. Without it the test gateway shows a neutral page; the e2e then opens the order itself.

Next, the store is yours to run: see [The store admin](#the-store-admin) for the panel, settings, billing, developers and webhooks.

## The storefront

| Path (under `/en` or `/bn`)                       | What it shows                                                                                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                               | Banner, tagline, categories, collections from `src/features/catalog/config.ts`, new arrivals.                                                                                      |
| `/shop`, `/category/[slug]`, `/collection/[slug]` | Filters (price in taka, category, in stock), sort, "Next page" / "Back to the first page" links. All of it is in the URL and works without JavaScript; invalid values are ignored. |
| `/product/[slug]`                                 | Gallery, variant picker (choice in `?variant=`), price, stock status, SKU, related products. Quantity 1-99 and Add to cart.                                                        |
| `/search?q=`                                      | Matching categories and a paged product list. Never indexed.                                                                                                                       |
| `/pages/[slug]`, `/policies/[kind]`, `/contact`   | Store pages, the four policies, contact with WhatsApp click-to-chat and opening hours.                                                                                             |

Notes:

- **Data** comes only from the public API through `src/features/catalog/`, cached by Next with tags (`store`, `catalog`, `product:<slug>`, `category:<slug>`, `collection:<slug>`, `page:<slug>`, expired by the webhook receiver) and a 60 s time. Only successful answers are cached. Search results are never cached. The cache lives in `.next/cache`, so it survives a restart of `pnpm start`; with the API down, cached pages keep working (stale) and others show an error screen with a retry link. Pages render per request (they call `connection()`), so `pnpm build` never calls the API and works with no key or with the API down.
- **Statuses:** a missing product, category, collection, page or policy is a real 404. A Next.js page cannot set a 503, so the "store paused", "maintenance" and "could not load" screens answer `200` with `noindex`.
- **Not applied:** the store's theme colours (`theme.primaryColor`, `accentColor`) are ignored on purpose; the Mati & Moni palette is fixed and contrast-checked. `theme.removePlatformBranding` is honoured ("Powered by Haatbase" in the footer).
- **Bengali:** text uses the API's `translations` where there are any, otherwise English with `lang="en"`. Lists, collections, breadcrumbs and cart lines carry translations now (API feedback 6, fixed); order lines do not (feedback 33).
- **Images** are plain `<img>` with the API's renditions in `srcset`, not the Next optimiser.
- **HTML** from the API is sanitised again on the server (`sanitize-html`, strict allow-list).
- **e2e:** `pnpm e2e` builds the site, serves it on port 3101 and drives it against the real API. Start the API first (`pnpm dev` in `haatbase-api`) and have the seeded store's publishable key in `.env.local`.

### Cart, checkout and orders

| Path (under `/en` or `/bn`) | What it does                                                                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/cart`                     | Lines, quantity steppers, coupon, warnings (sold out, price changed, unavailable), totals exactly as the API sends them. Checkout only when the cart is `ok`.           |
| `/checkout`                 | Contact (phone in E.164: `01712345678` and Bengali digits are converted), address with a 64-district select, delivery options for the district, payment, note, summary. |
| `/order/[id]`               | Status, items, totals, address, timeline, shipments, invoice PDF, the cash-on-delivery code box, payment retry. Not indexed, never cached.                              |
| `/track`                    | Order number plus phone. Every mismatch is the same "not found".                                                                                                        |
| `/cart/recover?token=`      | Cart recovery link from an email. Needs a button press; the token leaves the address bar at once.                                                                       |

How it works:

- **Browser to API directly** with the publishable key (rate limits are per IP, so nothing is proxied). The guest **cart token** is in localStorage, keyed by publishable key, made on the first add (once, even across tabs), dropped when the API no longer knows it, and shared between tabs. A visitor who never adds anything makes no cart request.
- **Order token:** the guest access token from checkout is kept per order id in localStorage for 7 days and pruned. It is never in a URL, log or cookie. Another device uses `/track`.
- **`Idempotency-Key`:** one UUID per attempt, kept in sessionStorage with a fingerprint of the request. The same request after a lost connection, timeout or 5xx re-sends the same key (the API answers with the order it already made); a changed request or a definite 4xx gets a new key. A double click sends once. After a reload the form and key come back, and if the cart is gone but the attempt is stored, "Finish my earlier order" replays it.
- **The one sum we do:** the checkout summary adds the chosen delivery to the cart total (the API documents `grandTotal` = cart total + shipping). Everywhere else money is only formatted.
- **Online payment:** the shopper is sent to `payment.redirectUrl` only if it is http(s); the order page polls for up to 90 seconds after the return. The local API has a test gateway (`/v1/test-gateway/...`), which the e2e uses.
- **Code in test mode:** codes reach only verified test recipients (API_FEEDBACK 11). The local WhatsApp provider is a dev sink: the message arrives in Mailpit (<http://localhost:8025>) addressed to `<digits>@whatsapp.devsink.local`.

### Accounts

| Path (under `/en` or `/bn`) | What it does                                                                                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/account/login`            | Email or phone plus password, or a "code on WhatsApp" tab. A safe `next` brings the shopper back. Signed-in shoppers are sent on.                     |
| `/account/register`         | Name, email and/or phone, password (10 or more characters), marketing and WhatsApp consent. The guest cart moves into the account.                    |
| `/account/forgot`           | Asks for a reset email (always the same answer).                                                                                                      |
| `/account/reset`            | Takes the token from `?token=` or from a pasted code, and a new password.                                                                             |
| `/account/verify-email`     | Same: a link verifies at once, otherwise a pasted code.                                                                                               |
| `/account`                  | Profile (name, email with the current password, language, consents) and an "unverified email" notice. The phone cannot be changed (API limit).        |
| `/account/addresses`        | Add, edit, delete, make default. Up to 20.                                                                                                            |
| `/account/orders`           | My orders, newest first, "Show more" follows the API cursor. `/account/orders/[id]` is the same order page as `/order/[id]`, opened with the session. |
| `/account/wishlist`         | Only when `store/info.features["wishlist.enabled"]`. A heart on every product card and page; signed-out shoppers go to sign-in and come back.         |

How it works:

- **Tokens:** the access and refresh tokens are in httpOnly, `SameSite=Lax` cookies (`Secure` in production) named `hb_c_at` and `hb_c_rt`, `Path=/`. Never in localStorage, a URL, a log or a readable cookie. A third cookie, `hb_c_hint`, is readable by scripts and holds only a first name: it tells the browser "someone is signed in" so the catalogue pages do not depend on who is signed in. The server never trusts it.
- **Handlers:** `/api/account/login|register|otp/verify` forward the guest cart token as `X-Cart-Token`, set the cookies and return the customer, never a token. `/api/account/logout` revokes the session and clears the cookies; `/api/account/me` says who is signed in. `/api/store/*` is a proxy for a **fixed list** of method + path pairs (`src/lib/session/customer-allowlist.ts`): me, addresses, wishlist, my orders, the cart calls, shipping rates, checkout, and an order's read, confirm, resend, payments and invoice PDF (streamed). It passes `Idempotency-Key` on and `Idempotent-Replayed` and `Content-Disposition` back, checks `Origin` on every write, and answers 401 `SESSION_EXPIRED` (clearing the cookies) when the session cannot be renewed. Token refresh is single-flight, like the staff one.
- **Direct from the browser** (they return no tokens, and the API limits by IP): `otp/request`, `password/forgot`, `password/reset`, `email/verify`.
- **Cart and checkout:** a guest talks to the API directly as before. A signed-in shopper has one live cart behind the cookie, so the same controller talks to the proxy and has no cart token. On sign-in the guest token goes up once, then is dropped from localStorage; on sign-out or an expired session the page falls back to a fresh guest cart; other tabs follow through a `BroadcastChannel`.
- **Checkout signed in:** contact comes from the account, the default saved address is chosen (or a new one, with "save this address"), and no order token is kept (the session opens the order). The idempotency attempt is tied to `member:<cart id>`; attempts are cleared whenever the shopper signs in or out, so one account's key is never replayed under another.
- **Reset and verify links:** the API turns `returnUrl` into a link only when the publishable key has `allowedOrigins` matching it (API_FEEDBACK 42). The rehearsal key has none, so those emails carry `Your code: ...` and the pages accept the pasted code. We always send a `returnUrl`.
- **Test mode:** customer emails and WhatsApp codes reach only verified test recipients (API_FEEDBACK 40), so a new local account gets no verification email and no code.

## The store admin

Sign in at `/admin`. The panel is English only, never indexed, and every page and handler answers `no-store`.

| Route                                                                         | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`                                                                      | Dashboard. The sales figures follow the plan (`analytics.level`): basic plans see the summary and sales for up to 30 days, advanced plans also see best sellers.                                                                                                                                                                                                                                                                                                                      |
| `/admin/products`, `/new`, `/<id>`                                            | List (search, status, category, low stock, "Load more"), create, and edit: details, Bengali text, categories, SEO, options and variants, pictures, stock, delete.                                                                                                                                                                                                                                                                                                                     |
| `/admin/products/csv`                                                         | Export and import (a trial run first), with the job's status and the rows that failed. Hidden or explained when the plan lacks `data_export.enabled` or `bulk_import.enabled`.                                                                                                                                                                                                                                                                                                        |
| `/admin/categories`                                                           | The category tree: create, edit, move, delete, Bengali names.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `/admin/collections`, `/<id>`                                                 | Collections and the product picker.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `/admin/billing`, `/billing/invoices/<id>`                                    | Plan, status, period and renewal or end date, pending cancellation, past-due and read-only warnings; usage against limits as text meters (near and over states); what the plan includes in plain words; published plans side by side with what changes; change plan, cancel at period end, resume, subscribe again and add-ons, each behind a confirmation that says money, dates and features lost; invoices with lines, payments and a PDF download. Writes need `billing:write`.   |
| `/admin/developers`, `/webhooks`, `/webhooks/<id>`, `/messages`, `/audit-log` | API keys (list, create, edit, rotate, revoke, reveal a test secret; the key this site runs on is marked), webhook endpoints with a delivery log and replay, the message log and the audit log. Each part is hidden without its read permission.                                                                                                                                                                                                                                       |
| `/admin/orders`                                                               | Orders with filters for status, payment, confirmation, payment method, source, dates and search, all kept in the address; cards on a phone; "Load more".                                                                                                                                                                                                                                                                                                                              |
| `/admin/orders/<id>`                                                          | Items, totals, customer, address, payments, shipments, refunds and the full timeline (staff notes included). Status moves only along the API's state machine, with a confirmation for cancel and return; "Confirm by hand" for a cash-on-delivery order still waiting for its code; notes; shipments (courier, tracking number and link); mark the cash as paid; full or partial refunds with a retry for a failed one; the invoice PDF. Buttons are disabled without `orders:write`. |
| `/admin/orders/new`                                                           | A phone order: pick products and variants, the customer's contact and address (districts as at checkout), a shipping rate or a typed charge, an optional coupon. Cash on delivery only (the API's rule).                                                                                                                                                                                                                                                                              |
| `/admin/customers`, `/<id>`                                                   | Search and "Load more"; addresses, order history linked to the orders, and the fields the API lets staff change (name, tags, private note, marketing, active or disabled; disabling asks first). Guest buyers have no customer record.                                                                                                                                                                                                                                                |
| `/admin/coupons`, `/new`, `/<id>`                                             | Create, edit and delete coupons: percentage (shown as %, sent as basis points), fixed (taka, sent as paisa) or free shipping; minimum order, largest discount, dates (Bangladesh time), total and per-customer uses, chosen products or categories. A plan without `coupons.enabled` gets a note instead.                                                                                                                                                                             |
| `/admin/settings/store`                                                       | Store profile: tagline, description, search text, contact (phones typed as `01712345678`, saved as E.164), social links, the announcement bar, opening hours and Bengali text. Name, currency, languages, time zone, tax, colours, cash-on-delivery rules and maintenance mode are shown but not editable here.                                                                                                                                                                       |
| `/admin/settings/branding`                                                    | Logo, favicon, banner and share picture (shared by test and live): upload, replace, remove, description for screen readers.                                                                                                                                                                                                                                                                                                                                                           |
| `/admin/settings/policies`, `/pages`, `/pages/new`, `/pages/<id>`             | Returns, shipping, privacy and terms as simple HTML, and custom pages (list, create, edit, publish, delete). No editor library: a text box. The API cleans the HTML and the shop cleans it again. Bengali text when the plan has it.                                                                                                                                                                                                                                                  |
| `/admin/settings/shipping`                                                    | Zones (districts and divisions picked from the API's codes, or none for the rest of Bangladesh) with flat or weight rates, price in taka sent as paisa, free over, days and cash-on-delivery.                                                                                                                                                                                                                                                                                         |
| `/admin/settings/payments`                                                    | What shoppers can use in the current mode. Test mode always uses the platform's test gateway (said on the page). Live mode shows the masked SSLCommerz credentials, a form that never shows them again, and remove with confirmation.                                                                                                                                                                                                                                                 |
| `/admin/settings/notifications`                                               | Per-event switches, the email sender, email templates (override per event and language, preview in a sandboxed frame, remove; needs `email.custom_templates.enabled`) and the WhatsApp number's status, templates and "Sync templates" (needs `whatsapp.own_number.enabled`). Connecting an own number is not offered here: it needs Meta credentials, which do not pass through this app.                                                                                            |
| `/admin/settings/test-recipients`                                             | Add an email or phone, verify it with the 6-digit code, remove it. In test mode customers only get messages at verified recipients.                                                                                                                                                                                                                                                                                                                                                   |
| `/admin/settings/staff`, `/roles`                                             | Invite, resend, change role and remove (never offered for yourself or the owner); roles with permission check boxes (only those you hold), create, edit and delete custom roles (needs `roles.custom.enabled`).                                                                                                                                                                                                                                                                       |

Everything calls the public API as the signed-in person through one handler, `/admin/api/*`, which only forwards the method and path pairs in `src/lib/session/staff-rules.ts`. What the staff member's role may not do is hidden, and the API's refusal is shown politely anyway. Money is typed as taka (`1,250.50`) and sent as integer paisa. Pictures go from the browser straight to storage with the presigned URL the API gives. A refund and a phone order each send one `Idempotency-Key` per attempt and keep it until the API gives a definite answer, so a double click or a lost connection cannot refund or order twice; after an unanswered attempt the form is locked and offers "Send again" with the same key.

### Settings

Settings live under `/admin/settings/*` with their own list of sections (a select on a phone). A section is read only for a role without its write permission, and a plan without a feature gets a note instead of the form. The store profile, pages, policies, branding and payment methods send no webhook, so after a successful write the staff handler expires the storefront's cache tags (`store`, and `pages` for pages) at once with `revalidateTag(tag, { expire: 0 })`; the rule says so with `revalidates`, and a failed write expires nothing. The shop shows a changed announcement or page without waiting for the 60 seconds.

### Billing, developers and live mode

The dashboard starts with a **setup checklist** (from `/onboarding`; each open step links to the page that finishes it, and the list folds away when everything is done) and shows the **live mode** status with a "Request live mode" action (a confirmation first; pending, approved and refused are worded). Billing and developers are in the table above.

- A **secret** from creating or rotating a key, or from creating or rotating a webhook endpoint, is shown once, in a dialog that cannot be closed by accident, with copy buttons and "I have saved it". It lives only in that dialog's state: it is not kept in the query cache, a URL or storage.
- `NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY` is compared with the key list, so the key this site runs on is marked, and rotating or revoking it says so first.
- Writes to billing and live mode are built and unit-tested but the e2e never sends them (it opens a confirmation and closes it).

### Webhooks

Haatbase can tell this site when a product changes, so the storefront shows the new price at once instead of after its one-minute cache.

1. Deploy the site, then in **Developers, Webhooks** create an endpoint for `https://<your-site>/api/webhooks/haatbase` with the events `product.created`, `product.updated`, `product.deleted` and `stock.low`.
2. The signing secret (`whsec_...`) is shown **once**. Put it in the site's environment as `HAATBASE_WEBHOOK_SECRET` (server only, never `NEXT_PUBLIC_`), and restart. While a secret is being rotated you may list both, comma-separated; remove the old one afterwards. Without it the receiver answers `503`.
3. The receiver reads the raw body (at most 1 MB), checks `Haatbase-Signature: t=<unix>,v1=<hmac>` in constant time, refuses a timestamp more than 5 minutes off, answers a repeated `Haatbase-Event-Id` with `200` and does the work once (in memory: expiring a tag twice is harmless), and logs only the event type and id.
4. What it refreshes: `product.created|updated|deleted` expire `product:<slug>`, `catalog` and the `category:<slug>` and `collection:<slug>` of the product's categories and collections. `stock.low` carries no slug, so it expires `catalog`. `ping` and other events do nothing. There are no category or collection events (API_FEEDBACK 72), so a renamed category shows after the cache time.

**Why local delivery does not work:** the API refuses local and private addresses (`localhost`, `127.0.0.1`, `192.168.x.x`; `422 WEBHOOK_URL_FORBIDDEN`) and has no setting to allow them (API_FEEDBACK 71), so a dev server cannot be an endpoint. Test the receiver without a tunnel with:

```sh
pnpm webhook:send product.updated <slug>        # to NEXT_PUBLIC_SITE_URL
pnpm webhook:send stock.low <slug> --url http://localhost:3102
```

It signs a sample event with `HAATBASE_WEBHOOK_SECRET`, posts it to `/api/webhooks/haatbase` and prints the answer. It never prints the secret. The e2e uses a fixed fake secret (`whsec_e2e_local_only`) for its own server, never one from the API. `pnpm build` fails if a `whsec_` secret is in the browser bundle.

## Scripts

| Script                | What it does                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`            | Dev server on port 3000.                                                                                                                                                                          |
| `pnpm build`          | Production build, then fails if a secret key is in the bundle or a prerendered page.                                                                                                              |
| `pnpm start`          | Serves the production build.                                                                                                                                                                      |
| `pnpm typecheck`      | TypeScript, strict.                                                                                                                                                                               |
| `pnpm lint`           | ESLint.                                                                                                                                                                                           |
| `pnpm format`         | Prettier, writes files.                                                                                                                                                                           |
| `pnpm test`           | Vitest.                                                                                                                                                                                           |
| `pnpm e2e`            | Playwright against a production build and the real local API (port 3101, `E2E_PORT` to change). Needs the API running and `.env.local` with a publishable key; it says so when not.               |
| `pnpm lighthouse`     | Lighthouse on mobile against a running production server (default `http://localhost:3102`): five pages, reports in `lighthouse-reports/`, exit 1 under a minimum score. See `docs/LIGHTHOUSE.md`. |
| `pnpm request-access` | Sends Mati & Moni's access request. `--email`, `--plan`, `--business`, `--help`.                                                                                                                  |
| `pnpm seed:catalog`   | Fills the test environment with demo data. Safe to re-run. `--force`, `--no-images`, `--help`.                                                                                                    |
| `pnpm test-recipient` | `add`, `verify` or `list` test recipients (email or WhatsApp).                                                                                                                                    |
| `pnpm webhook:send`   | `<event> [slug] [--url <site>]`: signs a sample webhook event with `HAATBASE_WEBHOOK_SECRET` and posts it to this site's receiver. For local testing; never prints the secret.                    |
| `pnpm make:images`    | Draws the seed images into `.cache/images` (`--preview` makes a contact sheet).                                                                                                                   |
| `pnpm gen:api`        | Regenerates `src/lib/haatbase/schema.d.ts` from `openapi/haatbase.json`. With `API_URL` set it refreshes the snapshot from `$API_URL/docs/openapi.json` first.                                    |

## Environment

All optional, so `pnpm build` works with no `.env.local`. Empty counts as unset. A bad value fails at startup with a message that names the variable and never prints the value.

| Variable                                      | Where  | Default                 | Notes                                                                                     |
| --------------------------------------------- | ------ | ----------------------- | ----------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_HAATBASE_API_URL`                | public | `http://localhost:4000` | API base URL.                                                                             |
| `NEXT_PUBLIC_SITE_URL`                        | public | `http://localhost:3000` | This site's own URL.                                                                      |
| `NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY`        | public | unset                   | Must start with `pk_`. Safe in the browser.                                               |
| `HAATBASE_SECRET_KEY`                         | server | unset                   | Must start with `sk_test_`. Never reaches the browser.                                    |
| `REQUEST_ACCESS_EMAIL`, `REQUEST_ACCESS_PLAN` | script | see `--help`            | Defaults for `pnpm request-access`.                                                       |
| `HAATBASE_WEBHOOK_SECRET`                     | server | unset                   | `whsec_...`, comma-separated while rotating. Without it the webhook receiver answers 503. |
| `API_URL`                                     | script | unset                   | Only for `pnpm gen:api`.                                                                  |

Build and test variables (not read by the running site):

| Variable                                                                                         | Used by                 | Notes                                                                                      |
| ------------------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------ |
| `NEXT_OUTPUT`                                                                                    | `next build`            | `standalone` makes a self-contained server in `.next/standalone` (the Dockerfile sets it). |
| `E2E_PORT`                                                                                       | `pnpm e2e`              | Port of the e2e server. Default 3101.                                                      |
| `E2E_STAFF_EMAIL`, `E2E_STAFF_PASSWORD`                                                          | staff e2e               | The owner's sign-in on the local API. Without them the staff tests are skipped.            |
| `E2E_TEST_PHONE`, `E2E_TEST_EMAIL`                                                               | shopper and journey e2e | A verified test phone and email. Without them those tests are skipped.                     |
| `MAILPIT_URL`                                                                                    | e2e                     | Where Mailpit listens. Default `http://localhost:8025`.                                    |
| `LIGHTHOUSE_URL`, `LIGHTHOUSE_MIN_PERFORMANCE` (and `_ACCESSIBILITY`, `_BEST_PRACTICES`, `_SEO`) | `pnpm lighthouse`       | Base URL and minimum scores (0 to 1 or 0 to 100).                                          |

## Testing

### Unit tests

`pnpm test` runs Vitest (no API needed). `pnpm lint` and `pnpm typecheck` should pass too. `pnpm build` also fails if a secret is in the browser bundle.

### End-to-end tests

`pnpm e2e` builds the site, serves it on port 3101 (`E2E_PORT` to change it) and drives it with Playwright against the real local API. Before you run it:

- The Haatbase API **and its worker** are running (`pnpm dev` and `pnpm dev:worker` in `haatbase-api`), with Mailpit at <http://localhost:8025>.
- `.env.local` has the publishable key of the seeded store (`pnpm seed:catalog`). Without it, or without the API, the run stops at once and says so.
- No other server of this repo is running while Playwright builds (both write `.next`).
- For the staff, journey and code tests: `E2E_STAFF_EMAIL` and `E2E_STAFF_PASSWORD`, and a verified test phone and email in `E2E_TEST_PHONE` and `E2E_TEST_EMAIL` (see below). Tests without their variables are skipped, and each says why.
- Optional: the publishable key's allowed origins list `http://localhost:3101`, so the payment test is sent back by the gateway (see step 8 of the journey).

**Rate limits.** The API limits, per IP unless said otherwise: 30 new carts and 60 checkouts per 10 minutes, 20 registrations per hour, 10 sign-ins per minute, 3 forgot-password emails per address per 15 minutes, 5 staff sign-ins per 15 minutes per email, and a per-staff call limit per minute. Do not run the full suite back to back; run one spec file while you work (`pnpm exec playwright test e2e/journey.spec.ts`). If a run fails only with `429`, wait for the window to pass.

**What a run leaves behind.** Everything is in the **test** environment of the store. Orders, carts and shopper accounts stay. The global teardown cancels the orders from the run that are still pending or confirmed, so their stock is released; shipped or delivered orders stay and keep their stock (the journey spec ships one). The staff specs delete what they create (products, categories, collections, coupons, pages, zones, roles, keys, endpoints), and an `afterAll` removes what a stopped run left. The saved staff session is in `e2e/.auth/staff.json` (git-ignored). Shared helpers for Mailpit and the shop are in `e2e/support/`.

Specs: `storefront`, `checkout`, `account`, `admin`, `orders`, `settings`, `developers` and `journey`. The sections below say what each group does.

#### The journey spec

`e2e/journey.spec.ts` is the whole story in one serial run, in three tests:

1. **The shopper**, in a fresh browser context shaped like a Pixel 7 phone, opens the home page, goes to the shop, opens a product (`diya-set-of-6`, which has plenty of stock), adds it to the cart, opens the cart, goes to checkout, fills the address with `E2E_TEST_PHONE`, chooses cash on delivery, places the order, reads the new code from Mailpit (only a message that arrived after the order, so an older code is never used) and confirms. The order page then shows the order number and "Your order is confirmed".
2. **Staff**, in a context that uses the saved session `e2e/.auth/staff.json`, find that order in `/admin/orders`, open it, confirm it by hand if the code had not already done so, add a shipment and see the order **Shipped**.
3. **The shopper** reloads the order page and sees it shipped with the tracking number, then finds it again on `/track` with the order number and phone.

It makes one cart, so do not run it in a loop. It is skipped, with a reason, when `E2E_TEST_PHONE` is not set, when there is no saved staff session (run `e2e/admin.spec.ts` first), or when the product is out of stock. A shipped order uses its stock for good, and the spec never restocks.

#### Checkout

`pnpm e2e` needs the API **and worker**. It adds to cart, changes quantities, uses `WELCOME10`, checks out to Dhaka with cash on delivery, pays on the test gateway, tracks an order, cuts the connection during checkout and checks there is one order, and checks 360 px layouts. The cash-on-delivery **code** step needs a verified test recipient: run `pnpm test-recipient add --whatsapp +8801700000001`, read the code in Mailpit (to `8801700000001@whatsapp.devsink.local`), `pnpm test-recipient verify ...`, then run `E2E_TEST_PHONE=+8801700000001 pnpm e2e`. Without `E2E_TEST_PHONE` that one step is skipped with a message. No secret key is needed in `.env.local`; pass it as a process variable to `pnpm test-recipient` only. The API allows 30 new carts and 60 checkouts per IP per 10 minutes, and e2e leaves orders in the test environment.

#### Accounts

`pnpm e2e` registers with a guest cart (the item survives the merge), checks that no token is visible to scripts, adds, edits and defaults addresses, checks out signed in with cash on delivery, finds the order in My orders and downloads its invoice, toggles the wishlist, signs out and in again, and checks the proxy, expiry and 360 px layouts. The OTP, forgot-password and verify-email tests are skipped unless a verified test recipient is given: `E2E_TEST_PHONE=+8801...` for the code, `E2E_TEST_EMAIL=you@example.com` for reset and verify (Mailpit shows the mail). The API allows 20 registrations and 10 logins per IP per hour/minute, so the suite registers three accounts and does not log in more than it must; do not run it in a loop. If you get `429`, wait for `retryAfterSeconds`.

#### Staff: products, orders, customers and coupons

`e2e/admin.spec.ts` and `e2e/orders.spec.ts` run against the real local API and its worker, on the rehearsal store in the **test** environment. It needs the owner's sign-in in `.env.local` (git-ignored; see `.env.example`):

```sh
E2E_STAFF_EMAIL=rehearsal-...@pending.haatbase.local
E2E_STAFF_PASSWORD=...
```

Without them every staff test is skipped with a message. No password is known for a store owner who accepted an invite on another machine: ask the API for a reset (`POST /v1/admin/auth/password/forgot`), read the "Reset your password" email in Mailpit and call `POST /v1/admin/auth/password/reset`. The test signs in, creates a product with two variants and one generated picture, publishes it and checks the shop, adjusts stock, creates a category and a collection, exports the CSV, checks 360 px layouts and then deletes what it created. The API allows 5 sign-ins per 15 minutes per email, so the run signs in once and keeps the session in `e2e/.auth/staff.json` (git-ignored). `orders.spec.ts` has a shopper place a guest cash-on-delivery order, then staff confirm it by hand, add a note, ship, deliver, mark the cash paid, refund part of it once, open a registered customer from their order (it needs one with an order, which `account.spec.ts` makes), download the invoice and check it is a PDF, make a coupon that works in the storefront cart and delete it, place and cancel a phone order, and check 360 px layouts. It makes two shopper carts (the API allows 30 per IP per 10 minutes) and leaves its orders in the test store. Do not run it in a loop; on a `429`, wait.

#### Settings

`e2e/settings.spec.ts` uses the same staff sign-in. It changes the announcement and checks the shop at once, makes and deletes a shipping zone with a rate, a custom page, a test recipient (the code is read from Mailpit at `MAILPIT_URL`, default <http://localhost:8025>), a custom role with an invited member, and flips one notification switch. Everything is put back; `afterAll` deletes what a stopped run left (names carry the run id).

Four shopper tests (cash-on-delivery code, WhatsApp code sign-in, password reset, email verification) need a verified test recipient: add and verify one phone and one email in **Settings, Test recipients** (the codes arrive in Mailpit; a WhatsApp code lands in the mailbox `<digits>@whatsapp.devsink.local`), then set `E2E_TEST_PHONE` and `E2E_TEST_EMAIL` in `.env.local`.

#### Developers

`e2e/developers.spec.ts` uses the same staff sign-in. It reads billing (and opens a confirmation, then closes it), opens an invoice and downloads its PDF, creates a **publishable** key named `e2e-<run>` with an allowed origin, edits it, rotates it and revokes it, creates a webhook endpoint for `https://example.com/haatbase-e2e` (skipped with a reason if the API refuses it, for example without DNS), pings it, rotates its secret and deletes it, loads the messages and audit log with a filter in the address, checks the dashboard, and proves the receiver: it makes its own product, changes the price in the panel, posts a signed `product.updated` and sees the new price at once. It never changes the plan, subscription, add-ons, live mode or store settings, never creates a secret key, and never touches the keys this site runs on.

### Lighthouse

`pnpm lighthouse` runs Lighthouse (mobile) on `/en`, `/bn`, `/en/shop`, one product page and `/en/cart` of a production server that is already running, using Playwright's Chromium:

```sh
NEXT_PUBLIC_SITE_URL=http://localhost:3102 pnpm build
pnpm exec next start --port 3102     # in another terminal
pnpm lighthouse                      # --url, --min-performance, --help
```

It writes HTML and JSON reports to `lighthouse-reports/` (git-ignored), prints the four scores per page and exits 1 when one is under its minimum (performance 80, the others 95). `docs/LIGHTHOUSE.md` has the scores before and after the fixes, what is left, and why the pages render on every request.

## Docker

The `Dockerfile` makes a small standalone server (Node 24 on Alpine, runs as the non-root `node` user, port 3000, with a health check on `/api/health`, which does not call the API).

```sh
docker build -t haatbase-demo-store:local \
  --build-arg NEXT_PUBLIC_HAATBASE_API_URL=https://api.example.com \
  --build-arg NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY=pk_test_... \
  --build-arg NEXT_PUBLIC_SITE_URL=https://shop.example.com .
docker run -p 3000:3000 -e HAATBASE_WEBHOOK_SECRET=whsec_... haatbase-demo-store:local
```

- The three `NEXT_PUBLIC_*` values are written into the browser bundle at build time, so they are build arguments. The publishable key is public by design.
- Server-only secrets (`HAATBASE_WEBHOOK_SECRET`, and `HAATBASE_SECRET_KEY` if you set it) are never build arguments. Pass them with `docker run -e`, so they are in no image layer. `.dockerignore` keeps `.env*`, `e2e/.auth` and reports out of the build.
- `pnpm build` runs inside the image build, so the secret check still guards the bundle.
- The build does not call the API, because the pages render per request.
- To reach an API on your own machine from the container, use `http://host.docker.internal:4000` as the API URL. Then the **browser** also uses that address, which only works on a machine that can resolve it. In a real deployment the API URL must be public: the server and the browser share one URL today.
- Set `NEXT_PUBLIC_SITE_URL` to the public address of the site, and list that address in the publishable key's allowed origins.
- The webhook receiver keeps its seen-event list in memory, so run one instance, or accept that an event may be handled twice (harmless: it only expires cache tags).
- The data cache lives in the container's `.next/cache`, so it starts empty after a restart.

## Project layout

- `src/lib/haatbase/`: generated types and small clients. `public.ts` is browser-safe; `store-server.ts`, `admin-server.ts` and `secret.ts` import `server-only`. `secret-client.ts` is the unguarded factory that scripts use.
- `src/lib/env/`: zod env validation, split into public and server.
- `src/features/admin/`: the staff client (`client.ts`), query hooks and toasts (`hooks.tsx`, `toast.tsx`), money parsing (`money.ts`), form schemas and body builders (`product-form.ts`, `variant-form.ts`, `stock-form.ts`, `taxonomy-form.ts`, `coupon-form.ts`, `customer-form.ts`, `manual-order.ts`), order logic (`order-logic.ts`: the status graph, refund amounts, shipments), the one-key-per-attempt submitter (`idempotent-submit.ts`), the invoice download (`invoice.ts`), variant, option and image logic (`product-logic.ts`), and the upload sequence (`upload.ts`). `src/components/admin/` has the panel; `nav.ts` there is the list of sections.
- `src/features/catalog/`: the data layer (cached API calls, error mapping) and the pure helpers (filters, variants, prices, sanitiser, JSON-LD, SEO, sitemap). `e2e/`: Playwright (`e2e/support/` has the shared Mailpit and shop helpers).
- `src/app/[locale]/`: the storefront, English (`/en`) and Bengali (`/bn`). `src/app/admin/`: the staff panel, English only and not indexed. Its handlers live under `/admin/api/*` so the session cookies can be `Path=/admin`.
- `src/lib/session/`: server-only sessions for staff **and** shoppers: cookies, `next` and Origin checks, the token runner (`withSessionToken`, with a kit per kind of session), the staff rule table (`staff-rules.ts`, one handler for `/admin/api/*`) and the shopper allow-list, single-flight token refresh. The shopper's handlers live under `src/app/api/account/*` and `src/app/api/store/*`; `src/features/account/` has the browser side (hint cookie, auth store, account api, schemas).
- `scripts/`: `request-access.ts`, `seed-catalog.ts` (data in `scripts/catalog/`), `test-recipient.ts`, `make-images.ts`, `webhook-send.ts`, `lighthouse.ts` (logic in `scripts/lib/`).
- `Dockerfile` and `.dockerignore`: the container image. `src/app/api/health/`: the health check route.
- `messages/`: translations. A test checks both files have the same keys and placeholders.

## API feedback

`API_FEEDBACK.md` lists every problem found while building this site on the public API: what happened, which endpoint, and a suggested fix. Check it before you work around something in the API.
