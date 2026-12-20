import { isGroceryListSummary, type GroceryListSummary } from "./grocery";
import { isCount, isObject, isServings } from "./guards";
import { isPantryItem, type PantryItem } from "./pantry";
import { isRecipeSummary, type RecipeSummary } from "./recipe";

export const homeMealSlots = ["breakfast", "lunch", "dinner", "snacks"] as const;

export type HomeMeal = {
  id: string;
  mealSlot: (typeof homeMealSlots)[number] | null;
  plannedServings: number | null;
  cookedMealId: string | null;
  /** Null when the planned recipe no longer exists. */
  recipe: RecipeSummary | null;
};

export type HomeResponse = {
  pantryCount: number;
  recipeCount: number;
  todayMeals: HomeMeal[];
  recommendations: { recipe: RecipeSummary; coveredCount: number; total: number }[];
  /** True when every pantry match is already planned for today. */
  hasOnlyPlannedMatches: boolean;
  /** Overdue items and items expiring in the next three days, soonest first. */
  expiring: PantryItem[];
  groceryList: GroceryListSummary | null;
};

function isHomeMeal(value: unknown): value is HomeMeal {
  return isObject(value) && typeof value.id === "string" &&
    (value.mealSlot === null || homeMealSlots.some((slot) => slot === value.mealSlot)) &&
    (value.plannedServings === null || isServings(value.plannedServings)) &&
    (value.cookedMealId === null || typeof value.cookedMealId === "string") &&
    (value.recipe === null || isRecipeSummary(value.recipe));
}

export function isHomeResponse(value: unknown): value is HomeResponse {
  return isObject(value) && isCount(value.pantryCount) && isCount(value.recipeCount) &&
    Array.isArray(value.todayMeals) && value.todayMeals.every(isHomeMeal) &&
    Array.isArray(value.recommendations) && value.recommendations.every((match) =>
      isObject(match) && isRecipeSummary(match.recipe) && isCount(match.coveredCount) && isCount(match.total)) &&
    typeof value.hasOnlyPlannedMatches === "boolean" &&
    Array.isArray(value.expiring) && value.expiring.every(isPantryItem) &&
    (value.groceryList === null || isGroceryListSummary(value.groceryList));
}
