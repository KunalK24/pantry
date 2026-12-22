import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { MAX_JSON_REQUEST_BYTES, readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { groceryListPreviewInputSchema } from "@/schemas/grocery-list-preview";
import { groceryListIdSchema } from "@/schemas/named-grocery-list";
import {
  GroceryListPreviewLimitError,
  GroceryListPreviewReferenceError,
  previewGroceryList,
} from "@/services/grocery-list-preview-service";
import { NamedGroceryListNotFoundError } from "@/services/named-grocery-list-service";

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
  const parsed = groceryListPreviewInputSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid grocery list preview", details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    return Response.json(await previewGroceryList(auth.user.id, id.data, parsed.data));
  } catch (error) {
    if (error instanceof NamedGroceryListNotFoundError) {
      return Response.json({ error: "Grocery list not found" }, { status: 404 });
    }
    if (error instanceof GroceryListPreviewReferenceError) {
      return Response.json({ error: "Grocery list preview references an unknown record" }, { status: 400 });
    }
    if (error instanceof GroceryListPreviewLimitError) {
      return Response.json({ error: "Grocery list can hold at most 1,000 items" }, { status: 400 });
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/grocery-lists/[id]/preview" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
