type RecipeOccurrence = { recipeId: string; source: "MANUAL" | "WEEKLY_PLAN"; plannedServings?: number | null };
type DraftLine = { id: string; name: string; quantity: string; unit: string };
type DraftLineState = {
  quantity: string;
  unit: string;
  checked: boolean;
  dismissed: boolean;
};

export function isOlderGroceryRevision(incoming: number | null, current: number | null) {
  return incoming !== null && current !== null && incoming < current;
}

/** Only user-editable values belong in the dirty baseline. Calculated quantities do not. */
export function groceryDraftFingerprint(
  recipes: RecipeOccurrence[],
  selectedPantryItemIds: string[],
  lines: DraftLine[],
  states: Record<string, DraftLineState>,
) {
  return JSON.stringify({
    recipes: recipes.map(({ recipeId, source, plannedServings }) =>
      `${source}:${recipeId}:${plannedServings ?? "batch"}`).sort(),
    selectedPantryItemIds: [...selectedPantryItemIds].sort(),
    items: lines.map((line) => {
      const state = states[line.id];
      return {
        id: line.id,
        manual: line.id.startsWith("custom:")
          ? { name: line.name, quantity: line.quantity, unit: line.unit }
          : null,
        quantityOverride: state && state.quantity !== line.quantity ? state.quantity : null,
        unitOverride: state && state.unit !== line.unit ? state.unit : null,
        checked: state?.checked ?? false,
        dismissed: state?.dismissed ?? false,
      };
    }).sort((a, b) => a.id.localeCompare(b.id)),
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
