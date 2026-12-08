import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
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
  const connectionString = requireRuntimeEnv("DATABASE_URL");
  const adapter = new PrismaPg({ connectionString });

  return new PrismaClient({ adapter });
}
