#!/usr/bin/env bash
# Vercel build entrypoint (wired up via vercel.json "buildCommand").
#
# Preview and production share one Neon database, so only production builds
# may run `prisma7 migrate deploy`. Previews used to run it too, which applied
# unmerged migrations to the production database and raced production builds
# for Prisma's advisory lock (P1002 timeouts).
#
# Set RUN_MIGRATIONS=1 to force migrations on a non-production build, e.g. once
# previews point at their own Neon branch.
set -euo pipefail

pnpm prisma7 generate
# Prisma 8 reads the same schema. This only writes files, it never connects.
pnpm prisma contract emit

if [ "${VERCEL_ENV:-}" = "production" ] || [ "${RUN_MIGRATIONS:-}" = "1" ]; then
  echo "vercel-build: VERCEL_ENV=${VERCEL_ENV:-unset}, applying migrations"
  pnpm prisma7 migrate deploy
else
  echo "vercel-build: VERCEL_ENV=${VERCEL_ENV:-unset}, skipping prisma7 migrate deploy"
fi

pnpm next build
