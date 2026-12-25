FROM node:22-alpine AS base

FROM ghcr.io/tutlylabs/sandbox:latest AS sandpack

FROM base AS builder
# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine to understand why libc6-compat might be needed.
RUN apk update
RUN apk add --no-cache libc6-compat
# Set working directory
WORKDIR /app

# install turbo globally
RUN npm install -g turbo

COPY . .
RUN turbo prune web --docker

# Add lockfile and package.json's of isolated subworkspace
FROM base AS installer
RUN apk update
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN npm install -g pnpm@10.25.0

# First install the dependencies (as they change less often)
COPY --from=builder /app/out/json/ .
COPY --from=builder /app/out/full/packages/db/prisma ./packages/db/prisma
COPY --from=builder /app/out/full/packages/db/prisma.config.ts ./packages/db/prisma.config.ts
COPY --from=builder /app/out/full/apps/web/scripts ./apps/web/scripts
RUN pnpm install

# Build the project
COPY --from=builder /app/out/full/ .

COPY --from=sandpack /www ./apps/web/public/sandpack

# skip env validation during build
ENV SKIP_ENV_VALIDATION=1

ENV NODE_ENV=production
ENV NEXT_PUBLIC_SANDPACK_BUNDLER_URL=/sandpack
# "new" turns the new look on for everyone. Photos fall back to a plain
# background without an address.
ARG NEXT_PUBLIC_LOOK=
ARG NEXT_PUBLIC_PHOTO_BASE_URL=
ENV NEXT_PUBLIC_LOOK=$NEXT_PUBLIC_LOOK
ENV NEXT_PUBLIC_PHOTO_BASE_URL=$NEXT_PUBLIC_PHOTO_BASE_URL

WORKDIR /app/packages/db
RUN pnpm prisma generate

WORKDIR /app
ARG APP_VERSION=dev
# Bake bundler version for cache-busting. A build id makes a browser on the
# previous version reload; without a real one, keep the framework's own.
RUN export NEXT_PUBLIC_SANDPACK_VERSION="$(cat ./apps/web/public/sandpack/version.txt 2>/dev/null || echo dev)" && \
    if [ "$APP_VERSION" != dev ]; then export NEXT_DEPLOYMENT_ID="$(printf '%s' "$APP_VERSION" | cut -c1-12)"; fi && \
    pnpm turbo build
RUN node apps/web/scripts/copy-vscode-assets.js

FROM base AS runner
WORKDIR /app

RUN apk add --no-cache git

# Don't run production as root
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
USER nextjs

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/scripts/start-server.mjs /app/apps/web/scripts/graceful-shutdown.mjs ./apps/web/scripts/

ENV NODE_ENV=production
# Docker sets HOSTNAME to the container id, which the server would bind to.
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
EXPOSE 3000

ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION

HEALTHCHECK --interval=5s --timeout=4s --start-period=60s --retries=2 \
  CMD wget -qO- "http://127.0.0.1:$PORT/api/health/startup" >/dev/null || exit 1

CMD ["node", "apps/web/scripts/start-server.mjs"]
