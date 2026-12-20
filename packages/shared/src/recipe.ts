import { isCount, isNullableString, isObject, isServings, isStringList } from "./guards";

export const recipeMealTypes = ["breakfast", "lunch", "dinner", "snack", "dessert"] as const;
export type RecipeMealType = (typeof recipeMealTypes)[number];

export type RecipeIngredient = {
  name: string;
  quantity: string | null;
  unit: string | null;
  brand: string | null;
  modifiers: string[];
  packageQuantity: string | null;
  packageUnit: string | null;
};

export type RecipeImage = {
  imageUrl: string | null;
  /** Changes whenever the photo does, so a versioned photo can be cached for good. */
  imageVersion?: string | null;
};

type RecipeBase = RecipeImage & {
  id: string;
  name: string;
  description: string | null;
  mealType: RecipeMealType | null;
  timeMinutes: number | null;
  servings: number | null;
  isFavorite: boolean;
};

export type IngredientAvailability = {
  index: number;
  name: string;
  quantity: string | null;
  unit: string | null;
  status: "full" | "partial" | "missing" | "unknown";
  availableQuantity: string | null;
  remainingQuantity: string | null;
};

export type RecipeAvailabilitySummary = {
  available: number;
  total: number;
  /** Counted as available, but only if an unknown package size is large enough. */
  tentative: number;
  isReady: boolean;
  neededCount: number;
  unknownCount: number;
  /** The first ingredients that are not fully covered. */
  needs: IngredientAvailability[];
};

export type RecipeSummary = RecipeBase & {
  ingredientCount: number;
  availability: RecipeAvailabilitySummary;
};

export type RecipeSummaryPage = {
  recipes: RecipeSummary[];
  nextCursor: string | null;
  /** Recipes matching the filters, across every page. */
  total: number;
};

export type RecipeDetail = RecipeBase & { ingredients: RecipeIngredient[]; instructions: string[] };

export function isSafeRecipeId(value: string): boolean {
  return value.length <= 100 && /^[A-Za-z0-9_-]+$/.test(value);
}

export function isRecipeImage(value: unknown, recipeId: string): value is RecipeImage {
  return isObject(value) && (value.imageUrl === null || value.imageUrl === `/api/recipes/${recipeId}/image`) &&
    (value.imageVersion === undefined || isNullableString(value.imageVersion));
}

/**
 * The photo address to request, or null when the recipe has no photo.
 * Lists and cards ask for "thumb", a small copy; the recipe page asks for the full photo.
 */
export function recipeImagePath(recipe: RecipeImage, size: "full" | "thumb" = "full"): string | null {
  if (!recipe.imageUrl) return null;
  const query = [
    size === "thumb" ? "size=thumb" : null,
    recipe.imageVersion ? `v=${encodeURIComponent(recipe.imageVersion)}` : null,
  ].filter(Boolean).join("&");
  return query ? `${recipe.imageUrl}?${query}` : recipe.imageUrl;
}

function isRecipeIngredient(value: unknown): value is RecipeIngredient {
  return isObject(value) && typeof value.name === "string" && isNullableString(value.quantity) &&
    isNullableString(value.unit) && isNullableString(value.brand) && isStringList(value.modifiers) &&
    isNullableString(value.packageQuantity) && isNullableString(value.packageUnit);
}

function isRecipeBase(value: unknown): value is RecipeBase {
  return isObject(value) && typeof value.id === "string" && isSafeRecipeId(value.id) &&
    typeof value.name === "string" && isNullableString(value.description) &&
    (value.mealType === null || recipeMealTypes.some((mealType) => mealType === value.mealType)) &&
    (value.timeMinutes === null || (isCount(value.timeMinutes) && value.timeMinutes > 0)) &&
    (value.servings === null || isServings(value.servings)) && typeof value.isFavorite === "boolean" &&
    isRecipeImage(value, value.id);
}

export function isIngredientAvailability(value: unknown): value is IngredientAvailability {
  return isObject(value) && isCount(value.index) && typeof value.name === "string" &&
    isNullableString(value.quantity) && isNullableString(value.unit) &&
    ["full", "partial", "missing", "unknown"].some((status) => status === value.status) &&
    isNullableString(value.availableQuantity) && isNullableString(value.remainingQuantity);
}

export function isIngredientAvailabilityResponse(value: unknown): value is { ingredients: IngredientAvailability[] } {
  return isObject(value) && Array.isArray(value.ingredients) && value.ingredients.every(isIngredientAvailability);
}

function isAvailabilitySummary(value: unknown): value is RecipeAvailabilitySummary {
  return isObject(value) && isCount(value.available) && isCount(value.total) && isCount(value.tentative) &&
    typeof value.isReady === "boolean" && isCount(value.neededCount) && isCount(value.unknownCount) &&
    Array.isArray(value.needs) && value.needs.every(isIngredientAvailability);
}

export function isRecipeSummary(value: unknown): value is RecipeSummary {
  return isObject(value) && isRecipeBase(value) && "ingredientCount" in value && isCount(value.ingredientCount) &&
    "availability" in value && isAvailabilitySummary(value.availability);
}

export function isRecipeSummaryPage(value: unknown): value is RecipeSummaryPage {
  return isObject(value) && Array.isArray(value.recipes) && value.recipes.every(isRecipeSummary) &&
    isNullableString(value.nextCursor) && isCount(value.total);
}

export function isRecipeDetail(value: unknown): value is RecipeDetail {
  return isObject(value) && isRecipeBase(value) && "ingredients" in value && Array.isArray(value.ingredients) &&
    value.ingredients.every(isRecipeIngredient) && "instructions" in value && isStringList(value.instructions);
}

/** Short pantry status for a planned recipe, such as "Need 2 ingredients". */
export function availabilityLabel(availability: RecipeAvailabilitySummary): string {
  if (availability.isReady) return "Ready to cook · ingredients on hand";
  const { neededCount, unknownCount } = availability;
  if (neededCount) return `Need ${neededCount} ${neededCount === 1 ? "ingredient" : "ingredients"}`;
  if (unknownCount) return `${unknownCount} ${unknownCount === 1 ? "amount needs" : "amounts need"} review`;
  return "Availability needs review";
}
