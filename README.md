# GrantMatch AI

GrantMatch AI is a comprehensive grant discovery and management platform built for nonprofits. The application helps organizations find relevant grant opportunities from multiple sources (Federal, California, Ohio, and other funding sources), manage their grant pipeline, and collaborate with team members throughout the grant application process.

## Platform Overview

### Core Purpose

GrantMatch AI streamlines the grant discovery process by:

- **Aggregating grants** from multiple government and institutional sources
- **Intelligent search & filtering** by deadline, funding amount, geography, and grant source
- **Organization-based collaboration** with multi-user support and team invitations
- **Detailed grant information** including eligibility, funding details, and application requirements
- **Organization match profiling** (entity type, revenue sources, budget, staff size, preferred award range, focus/service areas, priority focus keywords) feeding the scoring engine

### User Journey

1. **Landing Page** (`/`) - Marketing site showcasing platform features (Fit Scores, Application Tracking, Updated Nightly)
2. **Registration** (`/register`) - Account creation with email/password or OAuth (Google)
3. **Onboarding** (`/(auth)/onboarding`) - Three-step process:
   - **Personal Info** - Name, phone, avatar upload
   - **Company Info** - Organization details, mission/description, address, focus areas, priority focus keywords (required; up to 5, “things you’d be thrilled to get funding for”)
   - **Team Invites** - Invite colleagues to join the organization
4. **Dashboard** (`/dashboard`) - Primary grant search interface with:
   - Advanced search filters (keyword, source, deadline, funding amount)
   - Active filter tags with quick removal
   - Paginated grant results with detailed card views
   - Grant count and real-time search feedback
5. **Grant Details** (`/grants/[id]`) - Comprehensive grant information including purpose, eligibility, funding details, and application links
6. **Profile** (`/profile`) - User account management plus org “Improve matches” form (entity type, revenue sources, budget/staff ranges, focus/service areas, priority focus)
7. **Organization** (`/org`) - Organization settings and team management (legacy; match profile now lives on `/profile`)

### Technology Stack

- **Frontend**: Next.js 16 + React 19 with App Router
- **Backend**: tRPC for type-safe APIs, Prisma ORM with PostgreSQL
- **Auth**: NextAuth.js with credential and OAuth (Google) providers
- **Styling**: Tailwind CSS v4+ with Shadcn UI components
- **Forms**: React Hook Form with Zod validation
- **State**: React Query (@tanstack/react-query) for server state management

### Matching & Scoring

- Organization profile signals: `entityType`, `revenueSources`, `budgetRange`, `staffRange`, `minAward`/`maxAward` (preferred award range), `focusAreas`, `serviceAreas`, `priorityFocusKeywords` (max 5, prioritized in purpose scoring)
- Onboarding requires priority focus keywords to avoid “mushy” matching
- Grant match scoring weights purpose, eligibility, geography, funding and is versioned via `scoringVersion`
- New organizations and scoring-profile updates force `scoringVersion` to the current `SCORING_VERSION` to ensure recompute when the model changes
- Match index runner: claim/resume tick that recomputes GrantMatch rows for OPEN/UNKNOWN grants only, uses org `scoringVersion`, and tracks status/cursor/claim fields on Organization
- Scoring emits structured reasons (labels + optional details + strength) stored in `grantMatch.subscoresJson.reasons`; the cheap “score unchanged” bump now refreshes explanation and reasons so UI always sees updated copy without requiring a full upsert

## Quick Start

1. **Install dependencies**: `pnpm install`
2. **Configure environment**: Copy `.env.example` to `.env` and set:
   - `DATABASE_URL` for PostgreSQL connection
   - Deployments: set `DATABASE_URL` or `POSTGRES_PRISMA_URL` in your hosting env (Vercel Postgres uses `POSTGRES_PRISMA_URL`) so `prisma7 generate` runs during builds
   - `PRISMA_CLIENT_ENGINE_TYPE` to `library` (default in `.env.example`) to ensure the Node query engine is used instead of the data-proxy client
   - `NEXTAUTH_URL` and `NEXT_PUBLIC_APP_URL` to `http://localhost:3005`
   - `NEXTAUTH_SECRET` for session encryption
   - Optional: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for OAuth
   - Optional: `RESEND_API_KEY` for email notifications
3. **Provision database**: `./start-database.sh` (regenerates local password)
4. **Run migrations**: `pnpm prisma7 migrate dev`
5. **Generate Prisma clients**: `pnpm prisma7 generate && pnpm prisma contract emit`
6. **Start dev server**: `pnpm dev` (runs on port 3005 with Turbopack)

## Application Structure

- `src/app/` — Next.js App Router pages and API routes
  - `(auth)/` - Auth route group (register, onboarding)
  - `login/`, `dashboard/`, `grants/[id]/`, `profile/`, `org/`, `verify-email/` - Main pages
  - `api/` - REST endpoints (auth, grants, organizations, onboarding, grant imports) + tRPC handler
- `src/components/` — Reusable React components
  - `ui/` - Shadcn UI primitives (button, form, card, input, select, dialog, etc.)
  - `auth/`, `grants/`, `onboarding/`, `profile/` - Feature-specific components
  - `layout/` - Navigation components (Header, MainNav, MobileNav, UserNav)
  - `providers/` - Context providers (NextAuth, tRPC/React Query)
- `src/lib/` — Client-side utilities
  - `trpc/` - tRPC client configuration
  - `hooks/` - Custom React hooks (useGrantSearch, etc.)
  - `types/` - TypeScript type definitions
  - Auth helpers, formatting utilities
- `src/server/` — Server-only code
  - `routers/` - tRPC router definitions
  - `trpc.ts` - tRPC context and procedure setup
- `prisma/` — Database layer
  - `schema.prisma` - Database schema definition
  - `migrations/` - Database migration history
  - Generated Prisma client output: `src/prisma/generated/client`
- `scripts/` — Utility scripts (password generation, data seeding, etc.)

## Database Schema

### Core Models

- **User** - User accounts with auth (email/password or OAuth), role management, organization membership
- **Account** - OAuth provider accounts (NextAuth.js adapter)
- **Session** - User sessions (NextAuth.js adapter)
- **Organization** - Nonprofit organizations with mission/description, address info, and matching fields (entity type, revenue sources, budget range, staff range, focus areas, service areas, priority focus keywords; match index status/cursor/claim tracking, scoringVersion)
- **Invitation** - Team invitations for organization collaboration (PENDING/ACCEPTED/REJECTED)
- **Grant** - Grant opportunities with comprehensive metadata:
  - Multi-source support (FEDERAL, CALIFORNIA, OHIO, OTHER)
  - Deadline tracking (CLOSED, FIXED, ONGOING, ROLLING, TBD, UNKNOWN)
  - Funding details (estimated amounts, award floor/ceiling, disbursement info)
  - Eligibility and geographic requirements
  - Federal grant specifics (agency code, CFDA list)
- **GrantDetail** - Extended grant information (purpose, description, eligibility requirements, funding details as JSON)
- **GrantImportRun** - Batch import tracking for grant data ingestion (QUEUED, IN_PROGRESS, COMPLETED, FAILED)

### Key Relationships

- Users belong to Organizations (many-to-one)
- Organizations have many Users and Invitations
- Grants optionally have one GrantDetail (one-to-one)
- Users can create GrantImportRuns

## Development Commands

- **Dev server**: `pnpm dev` - Starts Next.js with Turbopack on port 3005
- **Build**: `pnpm build` - Runs `prisma7 generate`, `prisma contract emit`, then `next build`
- **Lint**: `pnpm lint` - Runs Biome (`pnpm format` to auto-format)
- **Typecheck**: `pnpm typecheck` - Runs `tsc --noEmit`
- **Start production**: `pnpm start` - Starts production server
- **Database setup**: `./start-database.sh` - Provisions local PostgreSQL
- **Migrations**: `pnpm prisma7 migrate dev` - Apply schema changes to database
- **Generate client**: `pnpm prisma7 generate` - Regenerate Prisma client after schema changes
- **Prisma 8 contract**: `pnpm prisma contract emit` - Regenerate it after schema changes
- Prisma 7 and 8 are installed side by side. Migrations and most queries use Prisma 7 (`prisma7`, `prisma7.config.js`, `db` from `src/lib/db.ts`). `prisma` is now Prisma 8 (`prisma.config.ts`), which writes its contract to `src/prisma/generated/prisma8`; code that has moved over uses `db8` from `src/lib/prisma8.ts`, on the same connection pool. Do not run `prisma db sign` or `prisma db migrate`: previews share the production database.
- **Import California grants**: `pnpm import:california` - Parse `source_files/california-grants-portal-data.csv` via the unified ingestion core
- **Sync CA grants (CKAN)**: `pnpm sync:ca-grants` - Runs the CKAN-based nightly sync locally (uses unified ingestion core)
- **Sync Federal grants (index)**: `pnpm sync:federal-grants` - Runs the Grants.gov index ingest (no detail fetch; details are on-demand)
- **Prisma Studio**: `pnpm prisma7 studio` - Visual database browser

## Cron-triggered grant sync

- Vercel Cron hits `/api/cron/sync-federal` every 6 hours and `/api/cron/sync-california` nightly (see `vercel.json`).
- Protect with `CRON_SECRET` in Vercel Project Settings (or `.env` locally). Requests must send `Authorization: Bearer <CRON_SECRET>`.
- Endpoints are lock-aware: if a recent run is in progress, they return `{ ok: true, skipped: true, reason: "lock-held" }` instead of starting a duplicate.
- Local test example: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3005/api/cron/sync-federal`.

## Grant sync & identity model

- **Sources**: Supports multiple sources (California CKAN and CSV, Federal index live; future-ready for others).
- **Identity**: Each grant carries `source`, `sourceRecordId` (preferred upstream id), `sourceKey` (hash fallback), and `number` (unique per-source). Portal IDs are deprecated for uniqueness.
- **Change detection**: `contentHash` detects field changes; `status` (`OPEN`/`CLOSED`/`UNKNOWN`) and `closedAt` track deadline/explicit closures; `lastSeenAt` marks sync freshness.
- **Run logging**: `GrantSyncRun` records each ingest with counters and schema snapshot; `GrantChange` logs CREATED/UPDATED/CLOSED/REOPENED/STATUS_CHANGED (plus `DETAILS_FETCHED` for on-demand detail pulls) with hashes and diffs.

## Running the California CKAN sync

1. Ensure `.env` has `DATABASE_URL`; set `TZ=America/Los_Angeles` in your environment if scheduling.
2. Run locally: `pnpm sync:ca-grants`.
3. Output: `GrantSyncRun` + `GrantChange` rows capture counts/errors; `Grant` rows are upserted idempotently.

## California CSV (legacy) import

- `pnpm import:california` uses the same unified ingestion core as CKAN, so identity/contentHash/status handling and logging are consistent.

## Federal ingestion & details

- Nightly index ingest (no full details): `pnpm sync:federal-grants` (envs: `FEDERAL_GRANTS_ELIGIBILITIES` default `12|13`; `FEDERAL_GRANTS_ROWS` default `500`; `FEDERAL_GRANTS_OPP_STATUSES` default `posted|forecasted|closed|archived`).
- Grant details are fetched on-demand when viewing a grant page or hitting `/api/grants/[id]/details`; failures don’t block page rendering. On-demand detail fetch logs a `GrantChange` with changeType `DETAILS_FETCHED`.

## Migrations (dev)

- Apply schema changes: `pnpm prisma7 migrate dev` (or `pnpm prisma7 migrate reset` to wipe dev data).
- Regenerate both clients after schema updates: `pnpm prisma7 generate && pnpm prisma contract emit`.

## Development & Testing

- `pnpm lint` runs Biome (lint + format); keep output clean before committing. ESLint and Prettier are not used
- Node 24 LTS is required (`.nvmrc`, and `engines.node: "24.x"` in package.json)
- `pnpm typecheck` runs the TypeScript compiler without emitting; use it to catch API/server regressions early
- Add Vitest or Playwright coverage where relevant; colocate specs as `*.test.ts` or `*.spec.tsx`
- Cover critical tRPC procedures and Prisma flows, and note manual QA in PR descriptions
- Use Server Components by default; add "use client" only when needed for interactivity
- Prefer tRPC calls over direct Prisma access in UI components

## Current Gaps & Risk Notes

- `src/app/api/gp/start/route.ts` and `src/app/api/gp/import/route.ts` are unauthenticated and accept arbitrary payloads; protect them with NextAuth, a shared secret header, or signed webhooks before exposing externally.
- `src/app/api/user/route.ts` is a stubbed PATCH handler that always succeeds without writing to the database; wire it to the User model before relying on profile edits.
- `src/app/api/grants/[id]/details/route.ts` swallows detail-fetch errors and always returns a response; consider surfacing failures (504/502) or returning the last-known payload with an error flag so the UI can react.
- Automated tests currently cover only grant detail mapping; add coverage for API routes, ingestion flows, and service-layer logic to prevent regressions.

## SOLID Practices

- **Single Responsibility**: Keep feature logic inside its route folder and move shared UI into `src/components/ui`.
- **Open/Closed**: Extend via new components or tRPC procedures instead of modifying stable code.
- **Liskov Substitution**: Define clear prop types and router contracts so alternatives drop in safely.
- **Interface Segregation**: Expose focused hooks/services rather than broad utility objects.
- **Dependency Inversion**: Have UI layers consume abstractions (tRPC calls, auth helpers) instead of direct Prisma access.

## Key Features & Implementation Notes

### Authentication & Authorization

- NextAuth.js v4 with custom credential provider
- Support for OAuth (Google) and email/password authentication
- Organization-based access control
- Email verification flow
- Session management with database persistence

### Grant Management

- Multi-source grant aggregation (Federal via grants.gov, state-level sources)
- Advanced search with compound filters (keyword, source, deadline range, funding amount)
- Paginated results with configurable page sizes
- Per-user bookmarking with statuses (Interested/Applied/Not for us), notes, and tags (max 10 per bookmark, 100 bookmarks/user) plus quick tag from dashboard cards and profile list filters
- Detailed grant views with rich metadata
- Import system for batch grant data ingestion with status tracking

### Organization Collaboration

- Multi-tenant architecture with organization isolation
- Team invitation system with email-based workflow
- Role-based access (USER, ADMIN)
- Shared grant pipeline across organization members

### UI/UX

- Responsive design with mobile-first approach
- Dark mode support throughout
- Loading states with React Suspense and skeleton components
- Error boundaries for graceful error handling
- Toast notifications for user feedback (Sonner)
- Animated gradients and visual polish on marketing pages

### Data Architecture

- Custom Prisma client output path (`src/prisma/generated/client`)
- JSON columns for flexible metadata (eligibility requirements, CFDA lists, funding details)
- Composite unique constraints for data integrity (portalId + source, email + organizationId)
- Optimistic date handling for various deadline types

## Workflow & PRs

- Use short, present-tense commits (`added search filters on dashboard`) and group related work; reference issues with `#id` when available
- PRs need a concise summary, visuals for UI work, and explicit notes on schema or env changes
- Confirm `pnpm lint` passes and Prisma commands (`migrate dev`, `generate`) ran successfully
- See `AGENTS.md` for deeper contributor guidance and AI agent workflows
- See `CLAUDE.md` for Claude Code-specific development guidelines
