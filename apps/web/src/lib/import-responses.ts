import { receiptText } from "@pantry/shared/receipt";

import { checkImportRateLimit } from "@/lib/import-rate-limit";
import { logger } from "@/lib/logger";
import { PantryImportError } from "@/services/pantry-extraction-service";
import { ImportDeadlineError } from "@/services/synchronous-import-service";

/** Counts one import, and returns the response to send when none are left today. */
export async function importLimitResponse(userId: string): Promise<Response | null> {
  const rateLimit = await checkImportRateLimit(userId);
  if (rateLimit.status === "limited") {
    return Response.json(
      { error: "Daily import limit reached. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }
  return rateLimit.status === "unavailable"
    ? Response.json({ error: "Pantry import is temporarily unavailable" }, { status: 503 })
    : null;
}

/** The response for a photo that could not be read into pantry items. */
export function importErrorResponse(error: unknown, route: string): Response {
  if (error instanceof ImportDeadlineError || error instanceof PantryImportError && error.code === "timeout") {
    return Response.json({ error: "Pantry import timed out. Please try again." }, { status: 504 });
  }
  if (error instanceof PantryImportError) {
    if (error.code === "rate_limited") { return Response.json({ error: "Pantry provider is busy. Please try again." }, { status: 429 }); }
    if (error.code === "not_configured") { return Response.json({ error: "Pantry import is unavailable" }, { status: 503 }); }
    if (error.code === "invalid_source") { return Response.json({ error: "Invalid pantry image" }, { status: 400 }); }
    if (error.code === "not_receipt") { return Response.json({ error: receiptText.notReceipt, code: "NOT_RECEIPT" }, { status: 422 }); }
    return Response.json({ error: "Pantry import failed. Please try again." }, { status: 502 });
  }
  logger.error("request.failed", error, { method: "POST", route });
  return Response.json({ error: "Internal Server Error" }, { status: 500 });
}
