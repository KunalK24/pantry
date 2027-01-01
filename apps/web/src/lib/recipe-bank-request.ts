import { requireAuth } from "@/lib/auth";
import { noStore } from "@/lib/auth-request";
import { logger } from "@/lib/logger";
import { InvalidPageCursorError } from "@/lib/page-cursor";
import { BankRecipeNotFoundError } from "@/services/recipe-bank-service";

/** Runs a signed-in request about Pantry's recipe collection, and turns known problems into messages people can read. */
export async function withBankAuth(request: Request, route: string, run: (userId: string) => Promise<Response>): Promise<Response> {
  try {
    const auth = await requireAuth(request);
    return auth.response ?? await run(auth.user.id);
  } catch (error) {
    if (error instanceof BankRecipeNotFoundError) {
      return Response.json({ error: "This recipe is no longer available." }, { status: 404, headers: noStore });
    }
    if (error instanceof InvalidPageCursorError) {
      return Response.json({ error: "Invalid recipe filters" }, { status: 400, headers: noStore });
    }
    logger.error("request.failed", error, { method: request.method, route });
    return Response.json({ error: "Internal Server Error" }, { status: 500, headers: noStore });
  }
}
