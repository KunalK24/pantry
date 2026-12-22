import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { listIngredientNames } from "@/services/ingredient-name-service";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) { return auth.response; }

  try {
    return Response.json({ names: await listIngredientNames(auth.user.id) });
  } catch (error) {
    logger.error("request.failed", error, { method: "GET", route: "/api/ingredient-names" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
