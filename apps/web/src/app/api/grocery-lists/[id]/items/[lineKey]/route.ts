import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import {
  MAX_JSON_REQUEST_BYTES,
  readBoundedJson,
  RequestTooLargeError,
} from "@/lib/request-json";
import {
  groceryItemCheckedSchema,
  groceryListIdSchema,
  groceryListLineKeySchema,
} from "@/schemas/named-grocery-list";
import {
  NamedGroceryListItemNotFoundError,
  NamedGroceryListNotFoundError,
  NamedGroceryListRevisionConflictError,
  setGroceryItemChecked,
} from "@/services/named-grocery-list-service";

type RouteContext = { params: Promise<{ id: string; lineKey: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAuth(request);
  if (auth.response) {return auth.response;}

  const params = await context.params;
  const id = groceryListIdSchema.safeParse(params.id);
  const lineKey = groceryListLineKeySchema.safeParse(params.lineKey);
  if (!id.success || !lineKey.success) {
    return Response.json({ error: "Grocery item not found", code: "ITEM_NOT_FOUND" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_JSON_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof RequestTooLargeError) {
      return Response.json({ error: "Request body is too large" }, { status: 413 });
    }
    return Response.json({ error: "Malformed JSON" }, { status: 400 });
  }
  const parsed = groceryItemCheckedSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid grocery item update" }, { status: 400 });
  }

  try {
    return Response.json(await setGroceryItemChecked(
      auth.user.id,
      id.data,
      lineKey.data,
      parsed.data,
    ));
  } catch (error) {
    if (error instanceof NamedGroceryListNotFoundError) {
      return Response.json({ error: "Grocery list not found" }, { status: 404 });
    }
    if (error instanceof NamedGroceryListItemNotFoundError) {
      return Response.json({ error: "Grocery item not found", code: "ITEM_NOT_FOUND" }, { status: 404 });
    }
    if (error instanceof NamedGroceryListRevisionConflictError) {
      return Response.json(
        { error: "Grocery list changed since it was loaded", code: "REVISION_CONFLICT" },
        { status: 409 },
      );
    }
    logger.error("request.failed", error, { method: "PATCH", route: "/api/grocery-lists/[id]/items/[lineKey]" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
