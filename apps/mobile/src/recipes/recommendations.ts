export type PantryRecipeRecommendation = {
  recipeId: string;
  name: string;
  pantryCoveredNames: string[];
  tentativePantryNames?: string[];
  missingNames: string[];
  total: number;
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

export type PantryRecipeRecommendationsResponse = {
  pantryCount: number;
  recipeCount: number;
  recommendations: PantryRecipeRecommendation[];
  ingredientAvailabilityByRecipe: Record<string, IngredientAvailability[]>;
};

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isIngredientAvailability(value: unknown): value is IngredientAvailability {
  return typeof value === "object" && value !== null &&
    "index" in value && typeof value.index === "number" && Number.isSafeInteger(value.index) && value.index >= 0 &&
    "name" in value && typeof value.name === "string" &&
    "quantity" in value && isNullableString(value.quantity) &&
    "unit" in value && isNullableString(value.unit) &&
    "status" in value && ["full", "partial", "missing", "unknown"].includes(String(value.status)) &&
    "availableQuantity" in value && isNullableString(value.availableQuantity) &&
    "remainingQuantity" in value && isNullableString(value.remainingQuantity);
}

export function isReadyToCook(rows: IngredientAvailability[] | undefined): boolean {
  return Boolean(rows?.length && rows.every((row) => row.status === "full"));
}

export function availabilityNote(row: IngredientAvailability): string {
  if (row.status === "unknown") return "Pantry quantity or unit needs checking";
  const amount = (quantity: string | null) => [quantity ?? "0", row.unit?.trim()].filter(Boolean).join(" ");
  return row.status === "full"
    ? `In pantry: ${amount(row.availableQuantity)}`
    : `In pantry: ${amount(row.availableQuantity)} · Need ${amount(row.remainingQuantity)} more`;
}

export function isPantryRecipeRecommendationsResponse(value: unknown): value is PantryRecipeRecommendationsResponse {
  if (typeof value !== "object" || value === null ||
    !("pantryCount" in value) || typeof value.pantryCount !== "number" || !Number.isSafeInteger(value.pantryCount) || value.pantryCount < 0 ||
    !("recipeCount" in value) || typeof value.recipeCount !== "number" || !Number.isSafeInteger(value.recipeCount) || value.recipeCount < 0 ||
    !("recommendations" in value) || !Array.isArray(value.recommendations) ||
    !("ingredientAvailabilityByRecipe" in value) || typeof value.ingredientAvailabilityByRecipe !== "object" ||
    value.ingredientAvailabilityByRecipe === null || Array.isArray(value.ingredientAvailabilityByRecipe) ||
    !Object.values(value.ingredientAvailabilityByRecipe).every((rows) => Array.isArray(rows) && rows.every(isIngredientAvailability))) return false;
  return value.recommendations.every((item: unknown) => typeof item === "object" && item !== null &&
    "recipeId" in item && typeof item.recipeId === "string" &&
    "name" in item && typeof item.name === "string" &&
    "pantryCoveredNames" in item && Array.isArray(item.pantryCoveredNames) && item.pantryCoveredNames.every((name: unknown) => typeof name === "string") &&
    "missingNames" in item && Array.isArray(item.missingNames) && item.missingNames.every((name: unknown) => typeof name === "string") &&
    "total" in item && typeof item.total === "number" && Number.isSafeInteger(item.total) && item.total >= 0 &&
    (!("tentativePantryNames" in item) || (Array.isArray(item.tentativePantryNames) && item.tentativePantryNames.every((name: unknown) => typeof name === "string"))));
}
