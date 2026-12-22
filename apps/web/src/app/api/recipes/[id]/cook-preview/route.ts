import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { cookPreviewQuerySchema } from "@/schemas/cooked-meal";
import { recipeIdSchema } from "@/schemas/recipe";
import { getCookingPreview } from "@/services/cooked-meal-service";
import { RecipeNotFoundError } from "@/services/recipe-service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }
  const id = recipeIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return Response.json({ error: "Invalid recipe ID" }, { status: 400 });
  }
  const { searchParams } = new URL(request.url);
  const query = cookPreviewQuerySchema.safeParse({
    servings: searchParams.get("servings"),
    date: searchParams.get("date"),
  });
  if (!query.success) {
    return Response.json({ error: "Invalid servings or date" }, { status: 400 });
  }

  try {
    return Response.json(await getCookingPreview(auth.user.id, id.data, query.data));
  } catch (error) {
    if (error instanceof RecipeNotFoundError) {
      return Response.json({ error: "Recipe not found" }, { status: 404 });
    }
    logger.error("request.failed", error, { method: "GET", route: "/api/recipes/[id]/cook-preview" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
