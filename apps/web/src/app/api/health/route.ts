import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const DATABASE_TIMEOUT_MS = 5_000;
const noStore = { "Cache-Control": "no-store" };

/** For uptime checks: 200 only when the app can reach its database. */
export async function GET() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("Database check timed out")), DATABASE_TIMEOUT_MS);
      }),
    ]);
    return Response.json({ status: "ok" }, { headers: noStore });
  } catch (error) {
    logger.error("health.database_unavailable", error);
    return Response.json({ status: "unavailable" }, { status: 503, headers: noStore });
  } finally {
    clearTimeout(timer);
  }
}
