import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured");
}

const createPrismaClient = () => {
  const adapter = new PrismaNeon({
    connectionString,
    // Opening a connection takes several trips to the database, so development keeps them between
    // clicks. Production uses the driver's 10 seconds, since a paused function can lose its connections.
    ...(process.env.NODE_ENV === "production" ? {} : { idleTimeoutMillis: 5 * 60 * 1000 }),
  });

  return new PrismaClient({
    adapter,
  });
};

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
