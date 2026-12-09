export type PantryRecipeRecommendation = {
  recipeId: string;
  name: string;
  pantryCoveredNames: string[];
  tentativePantryNames?: string[];
  missingNames: string[];
  total: number;
};

export function isPantryRecipeRecommendationsResponse(value: unknown): value is {
  pantryCount: number;
  recipeCount: number;
  recommendations: PantryRecipeRecommendation[];
} {
  if (typeof value !== "object" || value === null ||
    !("pantryCount" in value) || typeof value.pantryCount !== "number" || !Number.isSafeInteger(value.pantryCount) || value.pantryCount < 0 ||
    !("recipeCount" in value) || typeof value.recipeCount !== "number" || !Number.isSafeInteger(value.recipeCount) || value.recipeCount < 0 ||
    !("recommendations" in value) || !Array.isArray(value.recommendations)) return false;
  return value.recommendations.every((item: unknown) => typeof item === "object" && item !== null &&
    "recipeId" in item && typeof item.recipeId === "string" &&
    "name" in item && typeof item.name === "string" &&
    "pantryCoveredNames" in item && Array.isArray(item.pantryCoveredNames) && item.pantryCoveredNames.every((name: unknown) => typeof name === "string") &&
    "missingNames" in item && Array.isArray(item.missingNames) && item.missingNames.every((name: unknown) => typeof name === "string") &&
    "total" in item && typeof item.total === "number" && Number.isSafeInteger(item.total) && item.total >= 0 &&
    (!("tentativePantryNames" in item) || (Array.isArray(item.tentativePantryNames) && item.tentativePantryNames.every((name: unknown) => typeof name === "string"))));
}
