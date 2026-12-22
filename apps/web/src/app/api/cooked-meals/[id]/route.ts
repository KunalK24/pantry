import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { cookedMealIdSchema } from "@/schemas/cooked-meal";
import { CookedMealNotFoundError, CookedMealPantryChangedError, undoCookedMeal } from "@/services/cooked-meal-service";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }
  const id = cookedMealIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return Response.json({ error: "Cooked meal not found" }, { status: 404 });
  }

  try {
    return Response.json(await undoCookedMeal(auth.user.id, id.data));
  } catch (error) {
    if (error instanceof CookedMealNotFoundError) {
      return Response.json({ error: "Cooked meal not found" }, { status: 404 });
    }
    if (error instanceof CookedMealPantryChangedError) {
      return Response.json({ error: "Your pantry just changed. Try again.", code: "PANTRY_CHANGED" }, { status: 409 });
    }
    logger.error("request.failed", error, { method: "DELETE", route: "/api/cooked-meals/[id]" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
