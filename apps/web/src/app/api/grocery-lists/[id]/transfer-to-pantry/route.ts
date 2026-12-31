import { Prisma } from "@/generated/prisma/client";
import { requireAuth } from "@/lib/auth";
import { ContentBlockedError, contentBlockedResponse } from "@/lib/content-filter";
import { logger } from "@/lib/logger";
import { MAX_JSON_REQUEST_BYTES, readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { groceryListIdSchema, groceryTransferSchema } from "@/schemas/named-grocery-list";
import { GroceryTransferAlreadyDoneError, GroceryTransferCycleConflictError, GroceryTransferInvalidError, GroceryTransferReferenceError, transferGroceryItemsToPantry } from "@/services/grocery-pantry-transfer-service";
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
  const parsed = groceryTransferSchema.safeParse(body);
  if (!parsed.success) {return Response.json({ error: "Invalid transfer", details: parsed.error.flatten() }, { status: 400 });}
  try {
    return Response.json(await transferGroceryItemsToPantry(auth.user.id, id.data, parsed.data));
  } catch (error) {
    if (error instanceof NamedGroceryListNotFoundError || error instanceof GroceryTransferReferenceError) {
      return Response.json({ error: "Grocery list, item, or pantry item not found" }, { status: 404 });
    }
    if (error instanceof GroceryTransferInvalidError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof GroceryTransferCycleConflictError) {
      return Response.json({ error: "Shopping cycle changed", code: "CYCLE_CONFLICT" }, { status: 409 });
    }
    if (error instanceof GroceryTransferAlreadyDoneError ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) {
      return Response.json({ error: "Grocery item already transferred", code: "ALREADY_TRANSFERRED" }, { status: 409 });
    }
    if (error instanceof NamedGroceryListRevisionConflictError ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
      return Response.json({ error: "Grocery list changed since it was loaded", code: "REVISION_CONFLICT" }, { status: 409 });
    }
    if (error instanceof ContentBlockedError) {
      return contentBlockedResponse(error);
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/grocery-lists/[id]/transfer-to-pantry" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
