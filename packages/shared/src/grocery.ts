import { isCount, isNullableString, isObject, isServings, isStringList } from "./guards";
import { isPantryItem, type PantryItem } from "./pantry";
import { isRecipeImage, type RecipeImage } from "./recipe";

export const MAX_GROCERY_RECIPES = 200;
export const MAX_GROCERY_ITEMS = 1000;

export type GroceryItem = {
  lineKey: string;
  name: string;
  baseQuantity: string;
  baseUnit: string;
  quantityOverride: string | null;
  unitOverride: string | null;
  checked: boolean;
  dismissed: boolean;
  pantryItemId: string | null;
  purchaseInstanceId?: string;
  transferred?: boolean;
};

export type GroceryRecipe = { recipeId: string; source: "MANUAL" | "WEEKLY_PLAN"; plannedServings?: number | null };

export type GroceryList = {
  id: string;
  name: string;
  revision: number;
  shoppingCycle?: number;
  importedWeeklyPlanId: string | null;
  updatedAt: string;
  recipes: GroceryRecipe[];
  items: GroceryItem[];
};

export type GroceryListSummary = { id: string; name: string; updatedAt: string; itemCount: number };
export type GrocerySnapshot = Pick<GroceryList, "importedWeeklyPlanId" | "recipes" | "items">;

export type GroceryPreviewLine = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  recipeIds: string[];
  pantryItemId?: string;
  pantryItemName?: string;
  calculation: "computed" | "manual" | "unresolved";
  warning?: string;
  coverage?: "tentative";
  /** Pantry stock of this ingredient in units that cannot be compared, such as "1 kg". */
  pantryCheck?: string;
  /** Everything the pantry holds of this ingredient. */
  pantryAmounts?: string[];
};

export type GroceryRecommendation = Partial<RecipeImage> & {
  recipeId: string;
  name: string;
  pantryCoveredNames: string[];
  tentativePantryNames?: string[];
  groceryOverlapNames: string[];
  missingNames: string[];
  total: number;
};

export type GroceryPantryCoverage = {
  id: string;
  name: string;
  needed: string;
  covered: string;
  toBuy: string;
  review: boolean;
};

export type GroceryPreview = {
  /** The list to save, with saved overrides and ticks carried over. */
  snapshot: GrocerySnapshot;
  lines: GroceryPreviewLine[];
  /** The recipes on this list. */
  recipes: { id: string; name: string; servings: number | null }[];
  /** Every recipe the user has saved, on this list or not. */
  recipeCount: number;
  recommendations: GroceryRecommendation[];
  pantryCoverage: GroceryPantryCoverage[];
  /**
   * Pantry stock for saved items that have no line here, such as recipe items the pantry now
   * covers, keyed by `lineKey`. Items with nothing in the pantry are left out.
   */
  itemPantryAmounts?: Record<string, string[]>;
};

/** A saved tick. `list` is the latest list, sent when the tick was saved without a revision. */
export type GroceryItemCheck = { lineKey: string; checked: boolean; revision: number; list?: GroceryList };

export type GroceryTransferResponse = {
  list: GroceryList;
  pantryItems: PantryItem[];
  transferred: { lineKey: string; purchaseInstanceId: string; pantryItemId: string }[];
};

/** Manual items belong to the user. Every other item is calculated from recipes and pantry. */
export function isManualGroceryItem(item: Pick<GroceryItem, "lineKey">): boolean {
  return item.lineKey.startsWith("custom:");
}

export function shownGroceryQuantity(item: GroceryItem): string {
  return item.quantityOverride ?? item.baseQuantity;
}

export function shownGroceryUnit(item: GroceryItem): string {
  return item.unitOverride ?? item.baseUnit;
}

/** Pantry items the user added to the list directly. */
export function selectedPantryItemIds(items: Pick<GroceryItem, "pantryItemId">[]): string[] {
  return [...new Set(items.flatMap((item) => item.pantryItemId ? [item.pantryItemId] : []))];
}

/** The list as plain text for the share sheet: its name, then one line per item still to buy. */
export function groceryShareText(name: string, items: GroceryItem[]): string {
  const clean = (value: string) => value.replace(/\s+/g, " ").trim();
  const lines = items.filter((item) => !item.checked && !item.dismissed)
    .map((item) => clean([shownGroceryQuantity(item), shownGroceryUnit(item), item.name].filter(Boolean).join(" ")));
  return [clean(name), "", ...lines].join("\n");
}

function isGroceryItem(value: unknown): value is GroceryItem {
  return isObject(value) && typeof value.lineKey === "string" && typeof value.name === "string" &&
    typeof value.baseQuantity === "string" && typeof value.baseUnit === "string" &&
    isNullableString(value.quantityOverride) && isNullableString(value.unitOverride) &&
    typeof value.checked === "boolean" && typeof value.dismissed === "boolean" &&
    isNullableString(value.pantryItemId) &&
    (value.purchaseInstanceId === undefined || typeof value.purchaseInstanceId === "string") &&
    (value.transferred === undefined || typeof value.transferred === "boolean");
}

function isGroceryRecipe(value: unknown): value is GroceryRecipe {
  return isObject(value) && typeof value.recipeId === "string" &&
    (value.source === "MANUAL" || value.source === "WEEKLY_PLAN") &&
    (value.plannedServings === undefined || value.plannedServings === null || isServings(value.plannedServings));
}

function isGroceryList(value: unknown): value is GroceryList {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" &&
    isCount(value.revision) &&
    (value.shoppingCycle === undefined || (isCount(value.shoppingCycle) && value.shoppingCycle >= 1)) &&
    isNullableString(value.importedWeeklyPlanId) && typeof value.updatedAt === "string" &&
    Array.isArray(value.recipes) && value.recipes.every(isGroceryRecipe) &&
    Array.isArray(value.items) && value.items.every(isGroceryItem);
}

export function isGroceryListSummary(value: unknown): value is GroceryListSummary {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.updatedAt === "string" && isCount(value.itemCount);
}

export function isGroceryListsResponse(value: unknown): value is { lists: GroceryListSummary[] } {
  return isObject(value) && Array.isArray(value.lists) && value.lists.every(isGroceryListSummary);
}

export function isGroceryListResponse(value: unknown): value is { list: GroceryList } {
  return isObject(value) && isGroceryList(value.list);
}

export function isGroceryItemCheck(value: unknown): value is GroceryItemCheck {
  return isObject(value) && typeof value.lineKey === "string" && typeof value.checked === "boolean" &&
    isCount(value.revision) && (value.list === undefined || isGroceryList(value.list));
}

export function isGroceryTransferResponse(value: unknown): value is GroceryTransferResponse {
  return isObject(value) && isGroceryList(value.list) &&
    Array.isArray(value.pantryItems) && value.pantryItems.every(isPantryItem) &&
    Array.isArray(value.transferred) && value.transferred.every((entry) =>
      isObject(entry) && typeof entry.lineKey === "string" &&
      typeof entry.purchaseInstanceId === "string" && typeof entry.pantryItemId === "string");
}

function isPreviewLine(value: unknown): value is GroceryPreviewLine {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.quantity === "string" && typeof value.unit === "string" && isStringList(value.recipeIds) &&
    (value.pantryItemId === undefined || typeof value.pantryItemId === "string") &&
    (value.pantryItemName === undefined || typeof value.pantryItemName === "string") &&
    (value.calculation === "computed" || value.calculation === "manual" || value.calculation === "unresolved") &&
    (value.warning === undefined || typeof value.warning === "string") &&
    (value.coverage === undefined || value.coverage === "tentative") &&
    (value.pantryCheck === undefined || typeof value.pantryCheck === "string") &&
    (value.pantryAmounts === undefined || isStringList(value.pantryAmounts));
}

function isRecommendation(value: unknown): value is GroceryRecommendation {
  return isObject(value) && typeof value.recipeId === "string" && typeof value.name === "string" &&
    isStringList(value.pantryCoveredNames) && isStringList(value.groceryOverlapNames) &&
    (value.tentativePantryNames === undefined || isStringList(value.tentativePantryNames)) &&
    isStringList(value.missingNames) && isCount(value.total) &&
    (value.imageUrl === undefined || isRecipeImage(value, value.recipeId));
}

function isPantryCoverage(value: unknown): value is GroceryPantryCoverage {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.needed === "string" && typeof value.covered === "string" &&
    typeof value.toBuy === "string" && typeof value.review === "boolean";
}

export function isGroceryPreviewResponse(value: unknown): value is GroceryPreview {
  return isObject(value) && isObject(value.snapshot) && isNullableString(value.snapshot.importedWeeklyPlanId) &&
    Array.isArray(value.snapshot.recipes) && value.snapshot.recipes.every(isGroceryRecipe) &&
    Array.isArray(value.snapshot.items) && value.snapshot.items.every(isGroceryItem) &&
    Array.isArray(value.lines) && value.lines.every(isPreviewLine) &&
    Array.isArray(value.recipes) && value.recipes.every((recipe) => isObject(recipe) &&
      typeof recipe.id === "string" && typeof recipe.name === "string" &&
      (recipe.servings === null || isServings(recipe.servings))) &&
    isCount(value.recipeCount) &&
    Array.isArray(value.recommendations) && value.recommendations.every(isRecommendation) &&
    Array.isArray(value.pantryCoverage) && value.pantryCoverage.every(isPantryCoverage) &&
    (value.itemPantryAmounts === undefined || (isObject(value.itemPantryAmounts) &&
      Object.values(value.itemPantryAmounts).every(isStringList)));
}
