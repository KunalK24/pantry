import { clientFetch } from "@/lib/client-cache";
import { groceryListInputSchema } from "@/schemas/grocery-list";

type RecipeSource = { recipeId: string; source: "MANUAL" | "WEEKLY_PLAN" };
type GroceryList = {
  id: string;
  name: string;
  revision: number;
  importedWeeklyPlanId: string | null;
  recipes: RecipeSource[];
  items: Array<{ pantryItemId: string | null }>;
};

export type GroceryListChoice = { id: string; name: string };

export class GroceryHandoffError extends Error {
  constructor(message: string, readonly code: "conflict" | "already-added" | "limit" | "unavailable") {
    super(message);
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : null;
}

function isRecipeSource(value: unknown): value is RecipeSource {
  const entry = record(value);
  return !!entry && typeof entry.recipeId === "string" && (entry.source === "MANUAL" || entry.source === "WEEKLY_PLAN");
}

function isGroceryList(value: unknown): value is GroceryList {
  const list = record(value);
  return !!list && typeof list.id === "string" && typeof list.name === "string" &&
    typeof list.revision === "number" && Number.isSafeInteger(list.revision) && list.revision >= 0 &&
    (typeof list.importedWeeklyPlanId === "string" || list.importedWeeklyPlanId === null) &&
    Array.isArray(list.recipes) && list.recipes.every(isRecipeSource) &&
    Array.isArray(list.items) && list.items.every((item) => {
      const entry = record(item);
      return !!entry && (typeof entry.pantryItemId === "string" || entry.pantryItemId === null);
    });
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

export async function listGroceryChoices(): Promise<GroceryListChoice[]> {
  const response = await clientFetch("/api/grocery-lists", { cache: "no-store" });
  const payload = record(await readJson(response));
  const choices = payload?.lists;
  if (!response.ok || !Array.isArray(choices) || !choices.every((entry: unknown) => {
    const list = record(entry);
    return !!list && typeof list.id === "string" && typeof list.name === "string";
  })) {
    throw new GroceryHandoffError("Unable to load grocery lists. Please try again.", "unavailable");
  }
  return choices.map((entry: unknown) => {
    const list = record(entry);
    return { id: String(list?.id), name: String(list?.name) };
  });
}

export async function addRecipeToGroceryList(recipeId: string, listId: string): Promise<GroceryListChoice> {
  const listResponse = await clientFetch(`/api/grocery-lists/${encodeURIComponent(listId)}`, { cache: "no-store" });
  const listPayload = record(await readJson(listResponse));
  if (!listResponse.ok || !isGroceryList(listPayload?.list)) {
    throw new GroceryHandoffError("Unable to load this grocery list. Please try again.", "unavailable");
  }
  const list = listPayload.list;
  if (list.recipes.some((entry) => entry.recipeId === recipeId)) {
    throw new GroceryHandoffError("This recipe is already on that grocery list.", "already-added");
  }
  if (list.recipes.length >= 200) {
    throw new GroceryHandoffError("This grocery list already has 200 recipe selections.", "limit");
  }

  const previewResponse = await clientFetch(`/api/grocery-lists/${encodeURIComponent(listId)}/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipes: [...list.recipes, { recipeId, source: "MANUAL" }],
      selectedPantryItemIds: [...new Set(list.items.flatMap((item) => item.pantryItemId ? [item.pantryItemId] : []))],
      importedWeeklyPlanId: list.importedWeeklyPlanId,
    }),
  });
  const previewPayload = record(await readJson(previewResponse));
  const snapshot = groceryListInputSchema.safeParse(previewPayload?.snapshot);
  if (!previewResponse.ok || !snapshot.success) {
    throw new GroceryHandoffError("Unable to calculate this grocery list. Please try again.", "unavailable");
  }

  const saveResponse = await clientFetch(`/api/grocery-lists/${encodeURIComponent(listId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...snapshot.data, expectedRevision: list.revision }),
  });
  if (saveResponse.status === 409) {
    throw new GroceryHandoffError("This grocery list changed elsewhere. Try again to use its latest version.", "conflict");
  }
  const savedPayload = record(await readJson(saveResponse));
  const savedList = record(savedPayload?.list);
  if (!saveResponse.ok || !savedList || typeof savedList.id !== "string" || typeof savedList.name !== "string") {
    throw new GroceryHandoffError("Unable to save this grocery list. Please try again.", "unavailable");
  }
  return { id: savedList.id, name: savedList.name };
}
