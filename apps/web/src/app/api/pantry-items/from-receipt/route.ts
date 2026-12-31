import { requireAuth } from "@/lib/auth";
import { ContentBlockedError, contentBlockedResponse } from "@/lib/content-filter";
import { logger } from "@/lib/logger";
import { MAX_JSON_REQUEST_BYTES, readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { receiptSaveInputSchema } from "@/schemas/receipt";
import { saveReceipt } from "@/services/receipt-save-service";

/** Adds a reviewed receipt to the pantry, all at once. Safe to repeat with the same `scanId`. */
export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }
  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_JSON_REQUEST_BYTES);
  } catch (error) {
    return error instanceof RequestTooLargeError
      ? Response.json({ error: "Request body is too large" }, { status: 413 })
      : Response.json({ error: "Malformed JSON" }, { status: 400 });
  }
  const parsed = receiptSaveInputSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid receipt items" }, { status: 400 });
  }
  try {
    return Response.json(await saveReceipt(auth.user.id, parsed.data), { status: 201 });
  } catch (error) {
    if (error instanceof ContentBlockedError) {
      return contentBlockedResponse(error);
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/pantry-items/from-receipt" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
