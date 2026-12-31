import { logger } from "@/lib/logger";
import { getMonthlyLimitReset } from "@/services/ai-usage-service";
import { hasPlus, isPlusRequiredForImports } from "@/services/plus-service";

const unavailable = () => Response.json({ error: "Import is temporarily unavailable" }, { status: 503 });

/** Returns the response to send when this account cannot use AI imports, or null when it can. */
export async function importAccessResponse(userId: string): Promise<Response | null> {
  try {
    if (isPlusRequiredForImports() && !await hasPlus(userId)) {
      return Response.json(
        { error: "Importing is part of Pantry Plus. You can still add this by hand.", code: "PLUS_REQUIRED" },
        { status: 403 },
      );
    }
  } catch (error) {
    logger.error("plus.check_failed", error);
    return unavailable();
  }

  let resetsAt: Date | null;
  try {
    resetsAt = await getMonthlyLimitReset(userId);
  } catch (error) {
    logger.error("ai_usage.check_failed", error);
    return unavailable();
  }
  if (!resetsAt) {
    return null;
  }
  const resetDay = resetsAt.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  return Response.json(
    {
      error: `You’ve used all of this month’s imports. You can import again on ${resetDay}, and you can still add this by hand.`,
      code: "MONTHLY_IMPORT_LIMIT",
    },
    { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((resetsAt.getTime() - Date.now()) / 1000))) } },
  );
}
