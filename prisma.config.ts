import { loadEnvFile } from "node:process";
import { defineConfig } from "prisma/config";

/**
 * The Prisma CLI's configuration. Prisma 7 no longer reads `.env` or takes the
 * datasource URL from `schema.prisma`, so the CLI gets both from here; the app
 * keeps passing the same `DATABASE_URL` to its driver adapter at runtime.
 *
 * Compose and the tests pass their variables in directly, so a missing `.env`
 * is not an error here.
 */
try {
  loadEnvFile();
} catch {
  // no `.env` to load
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // `next build` runs `prisma generate` with no database configured (ADR 0003),
  // so the URL is only declared when the caller supplied one. `migrate deploy`
  // and the seed always run with it set.
  ...(process.env.DATABASE_URL
    ? { datasource: { url: process.env.DATABASE_URL } }
    : {}),
});
