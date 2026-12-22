import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { MAX_JSON_REQUEST_BYTES, readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { groceryListIdSchema, groceryShoppingCycleSchema } from "@/schemas/named-grocery-list";
import { startGroceryShoppingCycle } from "@/services/grocery-pantry-transfer-service";
import { NamedGroceryListNotFoundError, NamedGroceryListRevisionConflictError } from "@/services/named-grocery-list-service";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAuth(request);
  if (auth.response) {return auth.response;}
  const id = groceryListIdSchema.safeParse((await context.params).id);
  if (!id.success) {return Response.json({ error: "Grocery list not found" }, { status: 404 });}
  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_JSON_REQUEST_BYTES);
  } catch (error) {
    return error instanceof RequestTooLargeError
      ? Response.json({ error: "Request body is too large" }, { status: 413 })
      : Response.json({ error: "Malformed JSON" }, { status: 400 });
  }
  const parsed = groceryShoppingCycleSchema.safeParse(body);
  if (!parsed.success) {return Response.json({ error: "Invalid shopping cycle" }, { status: 400 });}
  try {
    return Response.json(await startGroceryShoppingCycle(auth.user.id, id.data, parsed.data));
  } catch (error) {
    if (error instanceof NamedGroceryListNotFoundError) {
      return Response.json({ error: "Grocery list not found" }, { status: 404 });
    }
    if (error instanceof NamedGroceryListRevisionConflictError) {
      return Response.json({ error: "Grocery list changed since it was loaded", code: "REVISION_CONFLICT" }, { status: 409 });
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/grocery-lists/[id]/shopping-cycle" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
