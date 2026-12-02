# Mati & Moni demo store

A storefront and store admin for a fictional Bangladeshi brand (handmade clay, jute and nakshi kantha home goods), built as an outside vendor on the Haatbase API. It uses only the public HTTP API, so it is both a reference for future vendors and an end-to-end test of the platform.

See `docs/PLAN.md` for the plan and `API_FEEDBACK.md` for problems found in the API.

**Status: Phase 1 (foundation).** The app has the layout shells, English/Bengali routing, the generated API client and env validation. There are no shop pages yet, and `/admin` is a placeholder.

## Run it

Needs Node 24 and pnpm 10.

```sh
pnpm install
cp .env.example .env.local   # optional: the app builds and runs without it
pnpm dev                     # http://localhost:3000, redirects to /en
```

Without a publishable key the home page says the store is not connected yet.

## Scripts

| Script           | What it does                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`       | Dev server on port 3000.                                                                                                                                       |
| `pnpm build`     | Production build, then fails if a secret key is found in `.next/static`.                                                                                       |
| `pnpm start`     | Serves the production build.                                                                                                                                   |
| `pnpm typecheck` | TypeScript, strict.                                                                                                                                            |
| `pnpm lint`      | ESLint.                                                                                                                                                        |
| `pnpm format`    | Prettier, writes files.                                                                                                                                        |
| `pnpm test`      | Vitest.                                                                                                                                                        |
| `pnpm gen:api`   | Regenerates `src/lib/haatbase/schema.d.ts` from `openapi/haatbase.json`. With `API_URL` set it refreshes the snapshot from `$API_URL/docs/openapi.json` first. |

## Environment

All optional, so `pnpm build` works with no `.env.local`. Empty counts as unset. A bad value fails at startup with a message that names the variable and never prints the value.

| Variable                               | Where  | Default                 | Notes                                                  |
| -------------------------------------- | ------ | ----------------------- | ------------------------------------------------------ |
| `NEXT_PUBLIC_HAATBASE_API_URL`         | public | `http://localhost:4000` | API base URL.                                          |
| `NEXT_PUBLIC_SITE_URL`                 | public | `http://localhost:3000` | This site's own URL.                                   |
| `NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY` | public | unset                   | Must start with `pk_`. Safe in the browser.            |
| `HAATBASE_SECRET_KEY`                  | server | unset                   | Must start with `sk_test_`. Never reaches the browser. |
| `API_URL`                              | script | unset                   | Only for `pnpm gen:api`.                               |

## Layout

- `src/lib/haatbase/`: generated types and small clients. `public.ts` is browser-safe; `store-server.ts`, `admin-server.ts` and `secret.ts` import `server-only`. `secret-client.ts` is the unguarded factory that scripts use.
- `src/lib/env/`: zod env validation, split into public and server.
- `src/app/[locale]/`: the storefront, English (`/en`) and Bengali (`/bn`). `src/app/admin/`: the staff panel, English only and not indexed.
- `messages/`: translations. A test checks both files have the same keys and placeholders.
