import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { listPantryRecipeRecommendations } from "@/services/recipe-recommendation-service";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) { return auth.response; }

  try {
    return Response.json(await listPantryRecipeRecommendations(auth.user.id));
  } catch (error) {
    logger.error("request.failed", error, { method: "GET", route: "/api/recipe-recommendations" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
