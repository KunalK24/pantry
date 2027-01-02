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
  /** Whether friends can see it. Missing from servers older than friends. */
  isShared?: boolean;
};

export type IngredientAvailability = {
  index: number;
  name: string;
  quantity: string | null;
  unit: string | null;
  status: "full" | "partial" | "missing" | "unknown";
  /** Null when there is no amount to compare, such as salt "to taste" or plain water. */
  availableQuantity: string | null;
  remainingQuantity: string | null;
  /** On hand only because it is one of the person's staples, not because the pantry has enough. */
  isAssumed?: true;
};

export type IngredientAvailabilityResponse = {
  /** One row per line of the recipe. An ingredient used in several steps has several rows. */
  ingredients: IngredientAvailability[];
  /** Different ingredients on hand, counted as in recipe lists. Missing from servers older than this field. */
  available?: number;
  total?: number;
};

export type RecipeAvailabilitySummary = {
  /** Different ingredients on hand. An ingredient on several lines of a recipe counts once. */
  available: number;
  total: number;
  /** Counted as available, but only if an unknown package size is large enough. */
  tentative: number;
  /** Counted as available only because they are staples. Missing from servers older than staples. */
  assumed?: number;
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

export type RecipeDetail = RecipeBase & {
  ingredients: RecipeIngredient[];
  instructions: string[];
  /** The page an imported recipe came from. */
  sourceUrl?: string | null;
  /** The friend whose recipe this was copied from. */
  savedFromName?: string | null;
  /** The owner's private notes. Never sent for a friend's recipe, and missing from servers older than notes. */
  notes?: string[];
};

export const maxRecipeNotes = 3;
export const maxRecipeNoteLength = 2000;

/** Adds a note when `before` is null, and removes one when `after` is null. */
export type RecipeNoteChange = { before: string | null; after: string | null };

/** A note on screen. A new one has no text saved yet. */
export type NotePaper = { key: string; note: string | null };

/** The saved notes, newest first. Each key follows its text, so what is typed on one stays put when another is deleted. */
export function notePapers(notes: string[]): NotePaper[] {
  return notes.map((note, index) => ({ key: `${notes.slice(0, index).filter((other) => other === note).length}:${note}`, note })).reverse();
}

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
    (value.isShared === undefined || typeof value.isShared === "boolean") &&
    isRecipeImage(value, value.id);
}

export function isIngredientAvailability(value: unknown): value is IngredientAvailability {
  return isObject(value) && isCount(value.index) && typeof value.name === "string" &&
    isNullableString(value.quantity) && isNullableString(value.unit) &&
    ["full", "partial", "missing", "unknown"].some((status) => status === value.status) &&
    isNullableString(value.availableQuantity) && isNullableString(value.remainingQuantity) &&
    (value.isAssumed === undefined || value.isAssumed === true);
}

export function isIngredientAvailabilityResponse(value: unknown): value is IngredientAvailabilityResponse {
  return isObject(value) && Array.isArray(value.ingredients) && value.ingredients.every(isIngredientAvailability) &&
    (value.available === undefined || isCount(value.available)) && (value.total === undefined || isCount(value.total));
}

function isAvailabilitySummary(value: unknown): value is RecipeAvailabilitySummary {
  return isObject(value) && isCount(value.available) && isCount(value.total) && isCount(value.tentative) &&
    (value.assumed === undefined || isCount(value.assumed)) &&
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
    value.ingredients.every(isRecipeIngredient) && "instructions" in value && isStringList(value.instructions) &&
    (!("sourceUrl" in value) || value.sourceUrl === undefined || isNullableString(value.sourceUrl)) &&
    (!("savedFromName" in value) || value.savedFromName === undefined || isNullableString(value.savedFromName)) &&
    (!("notes" in value) || value.notes === undefined || isStringList(value.notes));
}
