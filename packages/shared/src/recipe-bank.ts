import { isNullableString, isObject } from "./guards";
import { isIngredientAvailabilityResponse, isRecipeDetail, type IngredientAvailabilityResponse, type RecipeDetail } from "./recipe";

/** The wording the institute asks for. Every recipe in the collection comes from it. */
export const recipeBankCredit = "Source: National Heart, Lung, and Blood Institute; National Institutes of Health; U.S. Department of Health and Human Services.";
/** The institute asks that its recipes never look like support for a product. */
export const recipeBankDisclaimer = "They don’t endorse Pantry. We checked and lightly edited this recipe.";

/** A recipe from Pantry's own collection. It can be read as it is, and saved to plan, shop for or change. */
export type BankRecipeDetail = RecipeDetail & {
  availability: IngredientAvailabilityResponse;
  /** This person's own copy, once saved. */
  savedRecipeId: string | null;
};

export function isBankRecipeDetail(value: unknown): value is BankRecipeDetail {
  return isObject(value) && isIngredientAvailabilityResponse(value.availability) &&
    isNullableString(value.savedRecipeId) && isRecipeDetail(value);
}

export function isSavedBankRecipe(value: unknown): value is { recipeId: string } {
  return isObject(value) && typeof value.recipeId === "string";
}

/** Foods someone can leave out of recipe ideas in one tap. The web service decides which ingredients count. */
export const avoidGroups = ["meat", "fish", "shellfish", "dairy", "eggs", "gluten", "nuts", "soy"] as const;
export type AvoidGroup = (typeof avoidGroups)[number];
export const avoidGroupLabels: Record<AvoidGroup, string> = {
  meat: "Meat & poultry", fish: "Fish", shellfish: "Shellfish", dairy: "Dairy", eggs: "Eggs", gluten: "Gluten", nuts: "Nuts", soy: "Soy",
};

/** Ways of eating that recipe ideas can be narrowed to. */
export const diets = ["pescatarian", "vegetarian", "vegan"] as const;
export type Diet = (typeof diets)[number];
export const dietLabels: Record<Diet, string> = { pescatarian: "Pescatarian", vegetarian: "Vegetarian", vegan: "Vegan" };

export const pantryFits = ["ready", "almost"] as const;
export type PantryFit = (typeof pantryFits)[number];
/** The most ingredients that can be missing for "almost". */
export const almostMissing = 3;
export const pantryFitLabels: Record<PantryFit, string> = { ready: "Ready to cook", almost: `Missing ${almostMissing} or fewer` };

export const maxAvoidedFoods = 20;
export const maxAvoidedFoodLength = 40;
export const avoidNote = "This isn’t an allergy check. Always read the full recipe and your food labels.";

/** `foods` are ingredients the person typed. */
export type BankFilters = { fit: PantryFit | null; diet: Diet | null; groups: AvoidGroup[]; foods: string[] };
export const noBankFilters: BankFilters = { fit: null, diet: null, groups: [], foods: [] };

export function countBankFilters({ fit, diet, groups, foods }: BankFilters): number {
  return Number(fit !== null) + Number(diet !== null) + groups.length + foods.length;
}

export function toggleAvoidGroup(filters: BankFilters, group: AvoidGroup): BankFilters {
  return { ...filters, groups: avoidGroups.filter((item) => filters.groups.includes(item) !== (item === group)) };
}

/** Adds what someone typed, which can be several foods with commas between them. */
export function addAvoidedFoods(filters: BankFilters, text: string): BankFilters {
  const typed = text.split(",").map((food) => food.trim().replace(/\s+/gu, " ").toLowerCase().slice(0, maxAvoidedFoodLength)).filter(Boolean);
  return { ...filters, foods: [...new Set([...filters.foods, ...typed])].slice(0, maxAvoidedFoods) };
}

export function removeAvoidedFood(filters: BankFilters, food: string): BankFilters {
  return { ...filters, foods: filters.foods.filter((item) => item !== food) };
}

/** The list address, without a page size or cursor. */
export function bankRecipeListPath(search: string, { fit, diet, groups, foods }: BankFilters): `/api/${string}` {
  const list = (items: readonly string[]) => items.map(encodeURIComponent).join(",");
  const extra = [
    search.trim() && `q=${encodeURIComponent(search.trim())}`,
    fit && `fit=${fit}`,
    diet && `diet=${diet}`,
    groups.length > 0 && `avoid=${list(groups)}`,
    foods.length > 0 && `without=${list(foods)}`,
  ].filter(Boolean);
  return `/api/${["recipe-bank?view=summary", ...extra].join("&")}`;
}

export function isBankFilters(value: unknown): value is BankFilters {
  return isObject(value) && (value.fit === null || pantryFits.some((fit) => fit === value.fit)) &&
    (value.diet === null || diets.some((diet) => diet === value.diet)) &&
    Array.isArray(value.groups) && value.groups.every((group) => avoidGroups.some((item) => item === group)) &&
    Array.isArray(value.foods) && value.foods.every((food) => typeof food === "string");
}
