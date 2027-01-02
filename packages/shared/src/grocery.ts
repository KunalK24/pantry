import { isCount, isNullableString, isObject, isServings, isStringList } from "./guards";
import { isPantryItem, type PantryItem } from "./pantry";
import { isRecipeImage, type RecipeImage } from "./recipe";

export const MAX_GROCERY_RECIPES = 200;
export const MAX_GROCERY_ITEMS = 1000;

/** An amount as a store sells it. */
export type GroceryStoreAmount = {
  quantity: string;
  unit: string;
  /** The amount in words, such as "2 bags (5 lb each)". */
  text: string;
  /** Recipes need so little of this staple that the shopper may already have enough. */
  isCheck?: true;
};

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
  /** What to buy, when it differs from what recipes need. Calculated by the server. */
  store?: GroceryStoreAmount;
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
  /** One of the person's staples, so they only need to check they still have some. */
  isStaple?: true;
};

export type GroceryRecommendation = Partial<RecipeImage> & {
  recipeId: string;
  name: string;
  pantryCoveredNames: string[];
  tentativePantryNames?: string[];
  /** The covered names that count only because they are staples. */
  assumedNames?: string[];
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
  /** Planned meals without a recipe whose ingredients are on this list. Missing when there are none. */
  simpleMeals?: { id: string; name: string }[];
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

/**
 * Recipe items saved before each ingredient had a single line. The preview combines them,
 * so a list that still has any should be saved again.
 */
export function isOutdatedGroceryItem(item: Pick<GroceryItem, "lineKey">): boolean {
  return item.lineKey.startsWith("computed:") || item.lineKey.startsWith("unresolved:");
}

export function shownGroceryQuantity(item: GroceryItem): string {
  return item.quantityOverride ?? item.baseQuantity;
}

export function shownGroceryUnit(item: GroceryItem): string {
  return item.unitOverride ?? item.baseUnit;
}

/** What to buy, unless the user chose their own amount. */
export function groceryStoreAmount(item: GroceryItem): GroceryStoreAmount | undefined {
  return item.quantityOverride === null && item.unitOverride === null ? item.store : undefined;
}

/** The amount to edit or add to the pantry: what was bought, which can be more than recipes need. */
export function purchasedGroceryAmount(item: GroceryItem): { quantity: string; unit: string } {
  const { quantity, unit } = groceryStoreAmount(item) ??
    { quantity: shownGroceryQuantity(item), unit: shownGroceryUnit(item) };
  return { quantity, unit };
}

/** Overrides for an amount the user entered, or none if it is the suggested one. */
export function groceryAmountOverride(item: GroceryItem, quantity: string, unit: string): Pick<GroceryItem, "quantityOverride" | "unitOverride"> {
  if (item.store) {
    // The suggestion can use another unit than the recipes, so the two belong together.
    return quantity === item.store.quantity && unit === item.store.unit
      ? { quantityOverride: null, unitOverride: null } : { quantityOverride: quantity, unitOverride: unit };
  }
  return { quantityOverride: quantity === item.baseQuantity ? null : quantity, unitOverride: unit === item.baseUnit ? null : unit };
}

/**
 * Whether to look at home before buying: recipes need little of it, it is a staple, or the pantry has
 * some in an amount that cannot be compared. An amount the user chose is always something to buy.
 */
export function shouldCheckAtHome(item: GroceryItem, line: GroceryPreviewLine | undefined): boolean {
  return item.quantityOverride === null && item.unitOverride === null &&
    Boolean(item.store?.isCheck || line?.pantryCheck || line?.isStaple);
}

/** The amount to show first, such as "1 bag (2 lb)". Empty for staples that only need a check. */
export function groceryAmountText(item: GroceryItem): string {
  const store = groceryStoreAmount(item);
  if (store) return store.isCheck ? "" : store.text;
  return [shownGroceryQuantity(item), shownGroceryUnit(item)].filter(Boolean).join(" ").trim();
}

/** The amount recipes use, such as "2 1/6 cups". */
export function groceryRecipeAmount(item: GroceryItem): string {
  return [item.baseQuantity, item.baseUnit].filter(Boolean).join(" ");
}

/** What recipes need, when the amount to buy is a different one. A bare count, such as "1/2", explains nothing. */
export function groceryNeedText(item: GroceryItem): string | undefined {
  const store = groceryStoreAmount(item);
  const need = groceryRecipeAmount(item);
  if (!store || !/\p{L}/u.test(need)) return undefined;
  return store.isCheck ? `Check you have ${need}, or buy ${store.text}` : `Need ${need}`;
}

/** An item as one phrase, such as "Flour: 1 bag (2 lb)" or "Kosher Salt: to taste". */
export function groceryItemText(item: GroceryItem): string {
  return [item.name, groceryAmountText(item)].filter(Boolean).join(": ");
}

/** Pantry items the user added to the list directly. */
export function selectedPantryItemIds(items: Pick<GroceryItem, "pantryItemId">[]): string[] {
  return [...new Set(items.flatMap((item) => item.pantryItemId ? [item.pantryItemId] : []))];
}

/** How many items are still to buy: not removed and not ticked off. */
export function groceryToBuyCount(items: Pick<GroceryItem, "checked" | "dismissed">[]): number {
  return items.filter((item) => !item.checked && !item.dismissed).length;
}

/** The list as plain text for the share sheet: its name, then one line per item still to buy. */
export function groceryShareText(name: string, items: GroceryItem[]): string {
  const clean = (value: string) => value.replace(/\s+/g, " ").trim();
  const lines = items.filter((item) => !item.checked && !item.dismissed)
    .map((item) => {
      const isCheck = groceryStoreAmount(item)?.isCheck;
      return clean(isCheck ? `${item.name}: check you have ${item.baseQuantity} ${item.baseUnit}` : groceryItemText(item));
    });
  return [clean(name), "", ...lines].join("\n");
}

function isStoreAmount(value: unknown): value is GroceryStoreAmount {
  return isObject(value) && typeof value.quantity === "string" && typeof value.unit === "string" &&
    typeof value.text === "string" && (value.isCheck === undefined || value.isCheck === true);
}

function isGroceryItem(value: unknown): value is GroceryItem {
  return isObject(value) && typeof value.lineKey === "string" && typeof value.name === "string" &&
    typeof value.baseQuantity === "string" && typeof value.baseUnit === "string" &&
    isNullableString(value.quantityOverride) && isNullableString(value.unitOverride) &&
    typeof value.checked === "boolean" && typeof value.dismissed === "boolean" &&
    isNullableString(value.pantryItemId) &&
    (value.purchaseInstanceId === undefined || typeof value.purchaseInstanceId === "string") &&
    (value.transferred === undefined || typeof value.transferred === "boolean") &&
    (value.store === undefined || isStoreAmount(value.store));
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
    (value.pantryAmounts === undefined || isStringList(value.pantryAmounts)) &&
    (value.isStaple === undefined || value.isStaple === true);
}

function isRecommendation(value: unknown): value is GroceryRecommendation {
  return isObject(value) && typeof value.recipeId === "string" && typeof value.name === "string" &&
    isStringList(value.pantryCoveredNames) && isStringList(value.groceryOverlapNames) &&
    (value.tentativePantryNames === undefined || isStringList(value.tentativePantryNames)) &&
    (value.assumedNames === undefined || isStringList(value.assumedNames)) &&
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
    (value.simpleMeals === undefined || (Array.isArray(value.simpleMeals) && value.simpleMeals.every((meal) =>
      isObject(meal) && typeof meal.id === "string" && typeof meal.name === "string"))) &&
    isCount(value.recipeCount) &&
    Array.isArray(value.recommendations) && value.recommendations.every(isRecommendation) &&
    Array.isArray(value.pantryCoverage) && value.pantryCoverage.every(isPantryCoverage) &&
    (value.itemPantryAmounts === undefined || (isObject(value.itemPantryAmounts) &&
      Object.values(value.itemPantryAmounts).every(isStringList)));
}
