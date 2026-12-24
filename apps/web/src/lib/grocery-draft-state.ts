import {
  isManualGroceryItem, selectedPantryItemIds,
  type GroceryItem, type GroceryPreview, type GroceryRecipe,
} from "@pantry/shared/grocery";

/** The list being edited. The server calculates its items; the user's own changes sit on top. */
export type GroceryDraft = {
  importedWeeklyPlanId: string | null;
  recipes: GroceryRecipe[];
  /** Pantry items the user added directly. Several can share one calculated line. */
  pantryItemIds: string[];
  items: GroceryItem[];
};

export function draftFromPreview(preview: GroceryPreview, pantryItemIds?: string[]): GroceryDraft {
  return { ...preview.snapshot, pantryItemIds: pantryItemIds ?? selectedPantryItemIds(preview.snapshot.items) };
}

export function countRecipes(recipes: GroceryRecipe[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { recipeId } of recipes) {
    counts.set(recipeId, (counts.get(recipeId) ?? 0) + 1);
  }
  return counts;
}

/**
 * Sets how many batches of a recipe the user added by hand, keeping every recipe in its place.
 * New batches go after the recipe's last one, or at the end if it is new to the list.
 */
export function withManualRecipeCount(recipes: GroceryRecipe[], recipeId: string, count: number): GroceryRecipe[] {
  const isManual = (entry: GroceryRecipe) => entry.source === "MANUAL" && entry.recipeId === recipeId;
  const current = recipes.filter(isManual).length;
  if (count > current) {
    const added = Array.from({ length: count - current }, () => ({ recipeId, source: "MANUAL" as const, plannedServings: null }));
    const last = recipes.findLastIndex(isManual);
    const at = last < 0 ? recipes.length : last + 1;
    return [...recipes.slice(0, at), ...added, ...recipes.slice(at)];
  }
  let toRemove = current - count;
  // Remove the newest batches first.
  return recipes.toReversed().filter((entry) => !(isManual(entry) && toRemove-- > 0)).toReversed();
}

/** Items with ticks the server has not confirmed yet. */
export function withTicks(items: GroceryItem[], ticks: ReadonlyMap<string, boolean>): GroceryItem[] {
  return ticks.size === 0 ? items
    : items.map((item) => ({ ...item, checked: ticks.get(item.lineKey) ?? item.checked }));
}

/** Ticks saved while the server was calculating, which its answer cannot include. */
export function ticksSince(sent: GroceryItem[], latest: GroceryItem[]): Map<string, boolean> {
  const before = new Map(sent.map((item) => [item.lineKey, item.checked]));
  return new Map(latest.filter((item) => before.has(item.lineKey) && before.get(item.lineKey) !== item.checked)
    .map((item) => [item.lineKey, item.checked]));
}

/** Only user-editable values belong in the dirty baseline. Calculated quantities do not. */
export function groceryDraftFingerprint({ recipes, pantryItemIds, items }: GroceryDraft) {
  return JSON.stringify({
    recipes: recipes.map(({ recipeId, source, plannedServings }) =>
      `${source}:${recipeId}:${plannedServings ?? "batch"}`).sort(),
    pantryItemIds: [...pantryItemIds].sort(),
    items: items.map((item) => ({
      id: item.lineKey,
      manual: isManualGroceryItem(item)
        ? { name: item.name, quantity: item.baseQuantity, unit: item.baseUnit }
        : null,
      quantityOverride: item.quantityOverride,
      unitOverride: item.unitOverride,
      checked: item.checked,
      dismissed: item.dismissed,
    })).sort((a, b) => a.id.localeCompare(b.id)),
  });
}

/** A successful checked-only save advances this one field in the clean baseline. */
export function withSavedGroceryCheck(fingerprint: string, lineKey: string, checked: boolean) {
  const value: unknown = JSON.parse(fingerprint);
  if (typeof value !== "object" || value === null || !("items" in value) || !Array.isArray(value.items)) {
    return fingerprint;
  }
  const item = value.items.find((candidate: unknown) =>
    typeof candidate === "object" && candidate !== null && "id" in candidate && candidate.id === lineKey,
  );
  if (typeof item !== "object" || item === null || !("checked" in item)) {
    return fingerprint;
  }
  item.checked = checked;
  return JSON.stringify(value);
}
