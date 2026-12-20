import { mealSlots, type MealSlot } from "@/meal-planner/plan";

export type PlannedMealToCook = { date: string; mealSlot: MealSlot | null; plannedServings: number | null };

export type CookingPreviewItem = {
  pantryItemId: string;
  name: string;
  quantity: string | null;
  unit: string | null;
  /** What should be left after cooking, or null when the amounts cannot be compared. */
  remaining: { quantity: string; unit: string | null } | null;
};

export type CookingPreview = {
  cookedMealId: string;
  servings: number | null;
  plannedMeal: { date: string; mealSlot: MealSlot | null } | null;
  items: CookingPreviewItem[];
  missingNames: string[];
};

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isCookingPreviewItem(value: unknown): value is CookingPreviewItem {
  return typeof value === "object" && value !== null &&
    "pantryItemId" in value && typeof value.pantryItemId === "string" &&
    "name" in value && typeof value.name === "string" &&
    "quantity" in value && isNullableString(value.quantity) &&
    "unit" in value && isNullableString(value.unit) &&
    "remaining" in value && (value.remaining === null || (typeof value.remaining === "object" &&
      "quantity" in value.remaining && typeof value.remaining.quantity === "string" &&
      "unit" in value.remaining && isNullableString(value.remaining.unit)));
}

export function isCookingPreview(value: unknown): value is CookingPreview {
  return typeof value === "object" && value !== null &&
    "cookedMealId" in value && typeof value.cookedMealId === "string" &&
    "servings" in value && (value.servings === null || typeof value.servings === "number") &&
    "plannedMeal" in value && (value.plannedMeal === null || (typeof value.plannedMeal === "object" &&
      "date" in value.plannedMeal && typeof value.plannedMeal.date === "string" &&
      "mealSlot" in value.plannedMeal && [null, ...mealSlots].some((slot) => slot === (value.plannedMeal as { mealSlot: unknown }).mealSlot))) &&
    "items" in value && Array.isArray(value.items) && value.items.every(isCookingPreviewItem) &&
    "missingNames" in value && Array.isArray(value.missingNames) && value.missingNames.every((name) => typeof name === "string");
}

export function isCookedMealResponse(value: unknown): value is { cookedMeal: { id: string } } {
  return typeof value === "object" && value !== null && "cookedMeal" in value &&
    typeof value.cookedMeal === "object" && value.cookedMeal !== null &&
    "id" in value.cookedMeal && typeof value.cookedMeal.id === "string";
}

export function isUndoCookedMealResponse(value: unknown): value is { unrestoredNames: string[] } {
  return typeof value === "object" && value !== null && "unrestoredNames" in value &&
    Array.isArray(value.unrestoredNames) && value.unrestoredNames.every((name) => typeof name === "string");
}

export function formatPantryAmount(quantity: string | null, unit: string | null): string {
  return [quantity, unit].filter(Boolean).join(" ") || "some";
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
