import type { AiCharge } from "@/lib/ai-usage";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

const DEFAULT_MONTHLY_LIMIT_USD = 1.5;
const MICROS_PER_USD = 1_000_000;

function monthlyLimitMicros(): number {
  const configured = process.env.AI_MONTHLY_LIMIT_USD;
  if (configured === undefined || configured === "") {
    return DEFAULT_MONTHLY_LIMIT_USD * MICROS_PER_USD;
  }
  const limit = Number(configured);
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new Error("AI_MONTHLY_LIMIT_USD must be a positive number");
  }
  return limit * MICROS_PER_USD;
}

/** Months run on UTC, so everyone's starts at the same moment. */
function monthStart(now: Date, monthsAhead = 0): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthsAhead, 1));
}

/** When this account can import again, or null while it still has some of this month's allowance. */
export async function getMonthlyLimitReset(userId: string, now = new Date()): Promise<Date | null> {
  const limit = monthlyLimitMicros();
  const { _sum: used } = await prisma.aiUsage.aggregate({
    where: { userId, month: monthStart(now) },
    _sum: { costMicros: true },
  });
  return (used.costMicros ?? 0) >= limit ? monthStart(now, 1) : null;
}

/** Adds one import to this month's total. The person already has their result, so a failure is only logged. */
export async function recordAiUsage(userId: string, source: string, charge: AiCharge, now = new Date()): Promise<void> {
  if (charge.costMicros === 0) {
    return;
  }
  const month = monthStart(now);
  try {
    await prisma.aiUsage.upsert({
      where: { userId_month_source: { userId, month, source } },
      create: { userId, month, source, imports: 1, ...charge },
      update: {
        imports: { increment: 1 },
        costMicros: { increment: charge.costMicros },
        inputTokens: { increment: charge.inputTokens },
        outputTokens: { increment: charge.outputTokens },
      },
    });
  } catch (error) {
    logger.error("ai_usage.record_failed", error, { source, costMicros: charge.costMicros });
  }
}
