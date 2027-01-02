import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { simpleMealIdSchema } from "@/schemas/cooked-meal";
import { getSimpleMealPreview, SimpleMealNotFoundError } from "@/services/cooked-meal-service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }
  const id = simpleMealIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return Response.json({ error: "Invalid meal ID" }, { status: 400 });
  }

  try {
    return Response.json(await getSimpleMealPreview(auth.user.id, id.data));
  } catch (error) {
    if (error instanceof SimpleMealNotFoundError) {
      return Response.json({ error: "This meal is no longer on your plan." }, { status: 404 });
    }
    logger.error("request.failed", error, { method: "GET", route: "/api/simple-meals/[id]/cook-preview" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
