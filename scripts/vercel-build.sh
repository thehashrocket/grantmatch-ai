#!/usr/bin/env bash
# Vercel build entrypoint (wired up via vercel.json "buildCommand").
#
# Preview and production share one Neon database, so only production builds
# may run `prisma migrate deploy`. Previews used to run it too, which applied
# unmerged migrations to the production database and raced production builds
# for Prisma's advisory lock (P1002 timeouts).
#
# Set RUN_MIGRATIONS=1 to force migrations on a non-production build, e.g. once
# previews point at their own Neon branch.
set -euo pipefail

pnpm prisma generate

if [ "${VERCEL_ENV:-}" = "production" ] || [ "${RUN_MIGRATIONS:-}" = "1" ]; then
  echo "vercel-build: VERCEL_ENV=${VERCEL_ENV:-unset}, applying migrations"
  pnpm prisma migrate deploy
else
  echo "vercel-build: VERCEL_ENV=${VERCEL_ENV:-unset}, skipping prisma migrate deploy"
fi

pnpm next build
