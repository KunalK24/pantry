import { requireAuth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { MAX_JSON_REQUEST_BYTES, readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { cookedMealInputSchema } from "@/schemas/cooked-meal";
import {
  CookedMealAlreadyCookedError,
  CookedMealInvalidAmountError,
  CookedMealPantryChangedError,
  recordCookedMeal,
} from "@/services/cooked-meal-service";
import { RecipeNotFoundError } from "@/services/recipe-service";

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_JSON_REQUEST_BYTES);
  } catch (error) {
    return error instanceof RequestTooLargeError
      ? Response.json({ error: "Request body is too large" }, { status: 413 })
      : Response.json({ error: "Malformed JSON" }, { status: 400 });
  }
  const input = cookedMealInputSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: "Invalid cooked meal", details: input.error.flatten() }, { status: 400 });
  }

  try {
    return Response.json({ cookedMeal: await recordCookedMeal(auth.user.id, input.data) }, { status: 201 });
  } catch (error) {
    if (error instanceof RecipeNotFoundError) {
      return Response.json({ error: "Recipe not found" }, { status: 404 });
    }
    if (error instanceof CookedMealInvalidAmountError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof CookedMealAlreadyCookedError) {
      return Response.json({
        error: "This meal was already marked as cooked, or is no longer on your plan.",
        code: "ALREADY_COOKED",
      }, { status: 409 });
    }
    if (error instanceof CookedMealPantryChangedError) {
      return Response.json({
        error: "Your pantry changed. Check the updated amounts and try again.",
        code: "PANTRY_CHANGED",
      }, { status: 409 });
    }
    logger.error("request.failed", error, { method: "POST", route: "/api/cooked-meals" });
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
