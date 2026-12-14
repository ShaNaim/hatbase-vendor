# Lighthouse on mobile

`pnpm lighthouse` runs Lighthouse (its default mobile emulation, slow 4G and a slowed CPU) on a
production server that is already running. It checks five pages: `/en`, `/bn`, `/en/shop`, one
product page (the first product the shop links to) and `/en/cart`.

## How to run it

```sh
NEXT_PUBLIC_SITE_URL=http://localhost:3102 pnpm build
pnpm exec next start --port 3102        # leave it running, in another terminal
pnpm lighthouse                          # or: pnpm lighthouse --url http://localhost:3102
```

- The API must be running and the store seeded, because the pages show real products.
- It uses the Chromium that Playwright installed (`pnpm exec playwright install chromium`).
- HTML and JSON reports go to `lighthouse-reports/` (git-ignored), one pair per page.
- It prints the four scores per page and exits with 1 when a score is under its minimum.
- Minimums: performance 80, accessibility 95, best practices 95, SEO 95. Change them with
  `--min-performance 90` (0 to 1 or 0 to 100) or `LIGHTHOUSE_MIN_PERFORMANCE`, and the same for
  `accessibility`, `best-practices` and `seo`.
- The base URL can also come from `LIGHTHOUSE_URL`.

Do not run it while Playwright is building (both write `.next`).

## Scores

Run on a laptop, against `next start` on localhost, with the local API.

| Page                                    | Perf before | Perf after | A11y before | A11y after | Best practices before | Best practices after | SEO before | SEO after |
| --------------------------------------- | ----------: | ---------: | ----------: | ---------: | --------------------: | -------------------: | ---------: | --------: |
| `/en`                                   |          94 |        100 |         100 |        100 |                    96 |                  100 |        100 |       100 |
| `/bn`                                   |         100 |        100 |         100 |        100 |                    96 |                  100 |        100 |       100 |
| `/en/shop`                              |         100 |        100 |          98 |        100 |                    96 |                  100 |        100 |       100 |
| `/en/product/cushion-and-diya-gift-set` |         100 |        100 |         100 |        100 |                    96 |                  100 |        100 |       100 |
| `/en/cart`                              |         100 |        100 |         100 |        100 |                    96 |                  100 |         66 |        66 |

The home page performance moved by a few points between runs without any change to it (its
largest paint is the banner image, which is already `fetchpriority="high"` and not lazy), so
treat differences of a few points as noise.

## What was fixed

- **Best practices 96 to 100, on every page.** The browser asked for `/favicon.ico` and got a 404,
  which Lighthouse reports as a console error. The site now has an icon (`src/app/icon.svg`), and
  Next adds the `<link rel="icon">`.
- **Accessibility 98 to 100 on the shop.** Product cards use an `h3`, but on the shop (and search,
  category, collection and wishlist pages) the list follows the page `h1` directly, so the heading
  order skipped a level. Cards there now use an `h2`. On the home and product pages the cards stay
  `h3` under their section `h2`.

## What is left, and why

- **`/en/cart` SEO is 66, on purpose.** The cart is private, so the site sends `noindex` (a header
  and a meta tag). Lighthouse reports that as "page is blocked from indexing". The script does not
  check SEO for that page and says so under the table; the score is still shown.
- **Back/forward cache is not used** (performance audit, not scored as a failure). Every storefront
  page is rendered on each request, and Next answers such pages with `Cache-Control: no-store`,
  which turns the cache off. See the next section.
- **Unused JavaScript (about 51 KiB) and legacy JavaScript (about 14 KiB)** come from React, Next
  and its polyfills. They are not cheap to remove from this repo.
- **One render-blocking stylesheet (about 100 ms estimated).** Next inlines nothing here; the whole
  stylesheet is small, so it is left as it is.
- **Localhost is not a real deployment.** There is no network, no CDN, no TLS and no compression
  layer in front of it, and the images come from a local MinIO. Scores on a real deployment will
  differ, usually lower for performance (real latency, a cold server) and equal for the rest. Run
  `pnpm lighthouse --url https://your-site` against the deployed site too.

## Why the pages are rendered on every request

In `next build` every `[locale]` page is marked `ƒ` (dynamic), none is `○` or `●`.
The cause is on purpose: `request()` in `src/features/catalog/api.ts` awaits `connection()` before
each API call, so a page that needs data is never prerendered. It was added so that `next build`
never calls the API (a build with the API down must work, as in the Docker build) and so that an
error answer is never frozen into a static page.

The API answers are still cached (the data cache, 60 seconds, tags expired by the webhook), so a
page costs a render but not an API call. Making the pages static or ISR means removing
`connection()`, letting the build call the API, and handling a failed call at build time (do not
freeze an error). That is a larger design change, so it was not done here.
