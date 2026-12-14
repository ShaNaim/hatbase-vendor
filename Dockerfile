# syntax=docker/dockerfile:1

# Mati & Moni demo store: a standalone Next.js server.
#
#   docker build -t haatbase-demo-store:local \
#     --build-arg NEXT_PUBLIC_HAATBASE_API_URL=https://api.example.com \
#     --build-arg NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY=pk_test_... \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://shop.example.com .
#   docker run -p 3000:3000 -e HAATBASE_WEBHOOK_SECRET=whsec_... haatbase-demo-store:local
#
# The three NEXT_PUBLIC_* values are written into the browser bundle at build time, so they are
# build ARGs (and the publishable key is public by design). Server-only secrets are NEVER
# ARGs: pass them with `docker run -e` so they stay out of every image layer.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-alpine AS base
RUN corepack enable
WORKDIR /app

# ---- dependencies: only the manifests, so this layer is reused until they change
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ---- build: `pnpm build` runs next build, then check-bundle (fails if a secret is in the bundle)
FROM base AS build
ARG NEXT_PUBLIC_HAATBASE_API_URL
ARG NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_HAATBASE_API_URL=$NEXT_PUBLIC_HAATBASE_API_URL \
    NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_HAATBASE_PUBLISHABLE_KEY \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# This repo has no public/ folder; the run stage copies one, so make sure it exists.
RUN mkdir -p public && pnpm build

# ---- run: the standalone server, the static files and public/, as a non-root user
FROM node:${NODE_VERSION}-alpine AS run
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "server.js"]
