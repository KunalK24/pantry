import type { CheckFailure } from "@pantry/shared/check-sync";
import { isGroceryPreviewResponse, selectedPantryItemIds, type GroceryList, type GroceryPreview, type GroceryRecipe } from "@pantry/shared/grocery";

import { ApiError, postJson } from "@/api/client";

export const LISTS_PATH = "/api/grocery-lists";
export const listPath = (id: string): `/${string}` => `${LISTS_PATH}/${encodeURIComponent(id)}`;

/** Asks the server what a list would hold with these recipes. Nothing is saved. */
export function previewList(
  list: GroceryList,
  token: string,
  sources: { recipes: GroceryRecipe[]; importedWeeklyPlanId: string | null } = list,
): Promise<GroceryPreview> {
  return postJson(`${listPath(list.id)}/preview`, {
    recipes: sources.recipes,
    selectedPantryItemIds: selectedPantryItemIds(list.items),
    importedWeeklyPlanId: sources.importedWeeklyPlanId,
  }, isGroceryPreviewResponse, token);
}

export function classifyCheckError(error: unknown): CheckFailure {
  if (!(error instanceof ApiError)) return "rejected";
  if (error.kind === "network" || (error.status ?? 0) >= 500) return "offline";
  if (error.status === 409) return "conflict";
  return error.status === 404 ? "missing" : "rejected";
}

let activeGroceryListId: string | null = null;
/** The list that was open last, so other screens add to the one the user is working on. */
export const getActiveGroceryListId = () => activeGroceryListId;
export const setActiveGroceryListId = (id: string) => { activeGroceryListId = id; };
