import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { recipeIdSchema } from "@/schemas/recipe";
import { getRecipeIngredientAvailability } from "@/services/recipe-recommendation-service";
import { RecipeNotFoundError } from "@/services/recipe-service";

type RouteContext = { params: Promise<{ recipeId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth(request);
  if (auth.response) { return auth.response; }

  const id = recipeIdSchema.safeParse((await context.params).recipeId);
  if (!id.success) { return Response.json({ error: "Invalid recipe ID" }, { status: 400 }); }

  try {
    return Response.json({ ingredients: await getRecipeIngredientAvailability(auth.user.id, id.data) });
  } catch (error) {
    if (error instanceof RecipeNotFoundError) {
      return Response.json({ error: "Recipe not found" }, { status: 404 });
    }
    logger.error("request.failed", error, { method: "GET", route: "/api/recipe-recommendations/[recipeId]" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
