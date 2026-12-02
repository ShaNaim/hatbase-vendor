# API feedback

Notes from building a store on Haatbase as an outside vendor.

Source: the public OpenAPI document, read in Phase 0. Items marked **source** were confirmed in the API's source code because the public docs did not say. Items marked **to check** have not been tried yet.

## Blocks or breaks something

| #   | Where                              | Problem                                                                                                                                                                              | Suggested fix                                                                                                  |
| --- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 1   | CORS on `/v1/store/*`              | `X-Order-Token` is not an allowed header, so a browser cannot read, confirm or pay for a guest order. Every guest order endpoint needs it. (**source**)                              | Add it to the allowed headers, with a test for every header the docs mention.                                  |
| 2   | Rate limits by IP                  | A server-side storefront sends every shopper from one IP, so they share limits such as 30 new carts, 60 checkouts and 30 coupon tries per 10 minutes. The docs do not warn about it. | Let a caller with a **secret** key pass the shopper's IP. Until then, document it.                             |
| 3   | `auth/refresh`, customer and staff | Two refreshes at the same moment count as token theft and end the session. Parallel requests are normal for a web app, and a lock is awkward across several servers. (**source**)    | Accept the previous token for a few seconds and return the same new pair.                                      |
| 4   | Webhooks in local development      | Local addresses are refused even in development, so a vendor cannot receive a webhook on their own machine without a public tunnel. (**source**)                                     | A small CLI that forwards test events to localhost, or a documented tunnel recipe. Keep the protection itself. |
| 5   | Reviews                            | `reviews.enabled` is sold on three plans and the `reviews:*` scopes exist, but there are no review endpoints.                                                                        | Build them, or remove the entitlement from plans until they exist.                                             |

## Missing or awkward

| #   | Where                               | Problem                                                                                                                                 | Suggested fix                                                                               |
| --- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 6   | `GET /v1/store/products` and search | Items have no `translations`, so a Bengali listing shows English titles until the product page is opened. Collections have none at all. | Return translations (or accept `?locale=`) on lists, cards and collections.                 |
| 7   | Collections                         | No list endpoint on the storefront, and no "featured" flag, so a home page must hard-code slugs.                                        | `GET /v1/store/collections` and a featured flag or position.                                |
| 8   | Product filters                     | No price range or facet counts, so a price slider has no bounds.                                                                        | Return facets, at least min and max price.                                                  |
| 9   | Sitemap                             | Products have `publishedAt` but no `updatedAt`, and every page must be fetched to list slugs.                                           | Add `updatedAt`, or a light slug list.                                                      |
| 10  | Webhook events                      | No category, collection, page, store-info or inventory events (only `stock.low`), so those cached pages can go stale.                   | Add `store.updated`, `category.*`, `collection.*`, `page.*` and a stock-availability event. |
| 11  | Test mode and one-time codes        | A code for an unverified phone is silently suppressed; checkout looks successful and nothing arrives.                                   | Say so in the checkout and OTP docs, and return a hint in test mode.                        |
| 12  | `PATCH /v1/admin/store`             | Object sections are replaced, not merged, so a form that sends one field clears the others. It is documented but easy to get wrong.     | Merge by default.                                                                           |
| 13  | Analytics                           | Today's numbers can be an hour old, so a "today" dashboard must count orders itself.                                                    | A live "today" summary.                                                                     |

## To check

| #   | Where                                 | Question                                                                                                                   |
| --- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 14  | `api_keys.max` = 2 on the trial plan  | Approval already creates two test keys. Can a trial store create live keys at all?                                         |
| 15  | Password reset and email verification | The link is only used when `returnUrl` matches an allowed origin. Does an empty origin list mean no link?                  |
| 16  | Presigned uploads                     | Does a vendor's own domain work, or is bucket CORS limited to the console? The deployment guide mentions only the console. |
