import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { MAX_JSON_REQUEST_BYTES, readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { receiptMatchInputSchema } from "@/schemas/receipt";
import { matchReceiptRows } from "@/services/receipt-save-service";

/** Finds what reviewed lines match in the pantry and on a grocery list. Changes nothing. */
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
  const parsed = receiptMatchInputSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid receipt items" }, { status: 400 });
  }
  try {
    return Response.json(await matchReceiptRows(auth.user.id, parsed.data));
  } catch (error) {
    logger.error("request.failed", error, { method: "POST", route: "/api/receipt-scans/matches" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
