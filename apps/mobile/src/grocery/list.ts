import { isPantryItem, type PantryItem } from "@/pantry/item";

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

export type GroceryList = {
  id: string;
  name: string;
  revision: number;
  shoppingCycle?: number;
  importedWeeklyPlanId: string | null;
  updatedAt: string;
  recipes: { recipeId: string; source: "MANUAL" | "WEEKLY_PLAN"; plannedServings?: number | null }[];
  items: GroceryItem[];
};

export type GroceryListSummary = {
  id: string;
  name: string;
  updatedAt: string;
  itemCount: number;
};

export type GroceryRecipe = GroceryList["recipes"][number];
export type GrocerySnapshot = Pick<GroceryList, "importedWeeklyPlanId" | "recipes" | "items">;
export type GroceryPreviewLine = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  recipeIds: string[];
  pantryItemId?: string;
  calculation: "computed" | "manual" | "unresolved";
  warning?: string;
  coverage?: "tentative";
  pantryCheck?: string;
};
export type GroceryItemCheck = { lineKey: string; checked: boolean; revision: number };
export type GroceryRecommendation = {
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
  snapshot: GrocerySnapshot;
  lines: GroceryPreviewLine[];
  recommendations: GroceryRecommendation[];
  pantryCoverage: GroceryPantryCoverage[];
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isNullableString = (value: unknown): value is string | null => value === null || typeof value === "string";

function isGroceryItem(value: unknown): value is GroceryItem {
  return isObject(value) && typeof value.lineKey === "string" && typeof value.name === "string" &&
    typeof value.baseQuantity === "string" && typeof value.baseUnit === "string" &&
    isNullableString(value.quantityOverride) && isNullableString(value.unitOverride) &&
    typeof value.checked === "boolean" && typeof value.dismissed === "boolean" &&
    isNullableString(value.pantryItemId) &&
    (value.purchaseInstanceId === undefined || typeof value.purchaseInstanceId === "string") &&
    (value.transferred === undefined || typeof value.transferred === "boolean");
}

function isRecipeOccurrence(value: unknown): value is GroceryRecipe {
  return isObject(value) && typeof value.recipeId === "string" &&
    (value.source === "MANUAL" || value.source === "WEEKLY_PLAN") &&
    (value.plannedServings === undefined || value.plannedServings === null ||
      (typeof value.plannedServings === "number" && Number.isSafeInteger(value.plannedServings) && value.plannedServings >= 1 && value.plannedServings <= 10_000));
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((part) => typeof part === "string");
}

function isGroceryList(value: unknown): value is GroceryList {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" &&
    typeof value.revision === "number" && Number.isSafeInteger(value.revision) && value.revision >= 0 &&
    (value.shoppingCycle === undefined || (typeof value.shoppingCycle === "number" && Number.isSafeInteger(value.shoppingCycle) && value.shoppingCycle >= 1)) &&
    isNullableString(value.importedWeeklyPlanId) && typeof value.updatedAt === "string" &&
    Array.isArray(value.recipes) && value.recipes.every(isRecipeOccurrence) &&
    Array.isArray(value.items) && value.items.every(isGroceryItem);
}

export function isGroceryListsResponse(value: unknown): value is { lists: GroceryListSummary[] } {
  return isObject(value) && Array.isArray(value.lists) && value.lists.every((list) =>
    isObject(list) && typeof list.id === "string" && typeof list.name === "string" &&
    typeof list.updatedAt === "string" && typeof list.itemCount === "number" &&
    Number.isSafeInteger(list.itemCount) && list.itemCount >= 0);
}

export function isGroceryListResponse(value: unknown): value is { list: GroceryList } {
  return isObject(value) && isGroceryList(value.list);
}

export function isGroceryItemCheck(value: unknown): value is GroceryItemCheck {
  return isObject(value) && typeof value.lineKey === "string" && typeof value.checked === "boolean" &&
    typeof value.revision === "number" && Number.isSafeInteger(value.revision) && value.revision >= 0;
}

export type GroceryTransferResponse = {
  list: GroceryList;
  pantryItems: PantryItem[];
  transferred: { lineKey: string; purchaseInstanceId: string; pantryItemId: string }[];
};

export function isGroceryTransferResponse(value: unknown): value is GroceryTransferResponse {
  return isObject(value) && isGroceryList(value.list) &&
    Array.isArray(value.pantryItems) && value.pantryItems.every(isPantryItem) &&
    Array.isArray(value.transferred) && value.transferred.every((entry) =>
      isObject(entry) && typeof entry.lineKey === "string" &&
      typeof entry.purchaseInstanceId === "string" && typeof entry.pantryItemId === "string");
}

export function isGroceryPreviewResponse(value: unknown): value is GroceryPreview {
  if (!isObject(value) || !isObject(value.snapshot) || !Array.isArray(value.lines) || !Array.isArray(value.recommendations) || !Array.isArray(value.pantryCoverage)) return false;
  const snapshot = value.snapshot;
  return isNullableString(snapshot.importedWeeklyPlanId) && Array.isArray(snapshot.recipes) &&
    snapshot.recipes.every(isRecipeOccurrence) && Array.isArray(snapshot.items) && snapshot.items.every(isGroceryItem) &&
    value.lines.every((line) => isObject(line) && typeof line.id === "string" && typeof line.name === "string" &&
      typeof line.quantity === "string" && typeof line.unit === "string" && isStringList(line.recipeIds) &&
      (line.pantryItemId === undefined || typeof line.pantryItemId === "string") &&
      (line.calculation === "computed" || line.calculation === "manual" || line.calculation === "unresolved") &&
      (line.warning === undefined || typeof line.warning === "string") &&
      (line.coverage === undefined || line.coverage === "tentative") &&
      (line.pantryCheck === undefined || typeof line.pantryCheck === "string")) &&
    value.recommendations.every((recommendation) => isObject(recommendation) &&
      typeof recommendation.recipeId === "string" && typeof recommendation.name === "string" &&
      isStringList(recommendation.pantryCoveredNames) && isStringList(recommendation.groceryOverlapNames) &&
      (recommendation.tentativePantryNames === undefined || isStringList(recommendation.tentativePantryNames)) &&
      isStringList(recommendation.missingNames) && typeof recommendation.total === "number" &&
      Number.isSafeInteger(recommendation.total) && recommendation.total >= 0) &&
    value.pantryCoverage.every((entry) => isObject(entry) && typeof entry.id === "string" &&
      typeof entry.name === "string" && typeof entry.needed === "string" &&
      typeof entry.covered === "string" && typeof entry.toBuy === "string" && typeof entry.review === "boolean");
}
