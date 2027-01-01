import { config as loadEnv } from "dotenv";
import { defineConfig } from "@prisma/prisma7/config";

loadEnv();

// Config for the Prisma 7 CLI (`prisma7`). Prisma 8 has its own, prisma.config.ts.
//
// This URL is only used by the Prisma 7 CLI (generate, migrate). The app's
// runtime client reads DATABASE_URL directly in src/lib/prisma.ts.
//
// Prefer the direct (non-pooled) connection: `prisma7 migrate` takes a
// session-level advisory lock, which PgBouncer in transaction mode (Neon's
// pooled endpoint) does not hold reliably, leading to P1002 lock timeouts.
// Locally only DATABASE_URL is set, so nothing changes there.
const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.DATABASE_URL ??
  process.env.POSTGRES_PRISMA_URL ??
  process.env.POSTGRES_URL;

if (!databaseUrl) {
  throw new Error(
    "Missing database connection string. Set DATABASE_URL (or DATABASE_URL_UNPOOLED / POSTGRES_URL_NON_POOLING).",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: databaseUrl,
    // shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
