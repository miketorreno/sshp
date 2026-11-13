import { PrismaClient } from "../generated/prisma";
import { requireRuntimeEnv } from "@/lib/runtime-env";

/**
 * The database seam every domain read and the auth system share.
 *
 * The client is built on first use rather than at import, because `next build`
 * imports this module to collect page data and a client built there would ask the
 * builder for a database it does not have. It is kept on `globalThis` so a
 * reloaded module in development reuses the pool rather than opening another.
 */

const globalForPrisma = globalThis as { prisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  return (globalForPrisma.prisma ??= connect());
}

function connect(): PrismaClient {
  requireRuntimeEnv("DATABASE_URL");

  return new PrismaClient();
}
