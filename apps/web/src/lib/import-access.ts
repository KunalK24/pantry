import { logger } from "@/lib/logger";
import { hasPlus, isPlusRequiredForImports } from "@/services/plus-service";

/** Returns the response to send when this account cannot use AI imports, or null when it can. */
export async function importAccessResponse(userId: string): Promise<Response | null> {
  if (!isPlusRequiredForImports()) {
    return null;
  }
  try {
    if (await hasPlus(userId)) {
      return null;
    }
  } catch (error) {
    logger.error("plus.check_failed", error);
    return Response.json({ error: "Import is temporarily unavailable" }, { status: 503 });
  }
  return Response.json(
    { error: "Importing is part of Pantry Plus. You can still add this by hand.", code: "PLUS_REQUIRED" },
    { status: 403 },
  );
}
