export type PantrySuggestion = {
  name: string;
  quantity?: string;
  unit?: string;
  brand?: string | null;
  modifiers?: string[];
  packageQuantity?: string | null;
  packageUnit?: string | null;
};
export type PantryExtractionResponse = { draft: { items: PantrySuggestion[] } };

export function isPantryExtractionResponse(value: unknown): value is PantryExtractionResponse {
  if (typeof value !== "object" || value === null || !("draft" in value)) return false;
  const draft = value.draft;
  if (typeof draft !== "object" || draft === null || !("items" in draft) || !Array.isArray(draft.items)) return false;
  return draft.items.length <= 100 && draft.items.every((item: unknown) =>
    typeof item === "object" && item !== null &&
    "name" in item && typeof item.name === "string" &&
    (!("quantity" in item) || typeof item.quantity === "string") &&
    (!("unit" in item) || typeof item.unit === "string") &&
    (!("brand" in item) || typeof item.brand === "string" || item.brand === null) &&
    (!("modifiers" in item) || Array.isArray(item.modifiers) && item.modifiers.every((part: unknown) => typeof part === "string")) &&
    (!("packageQuantity" in item) || typeof item.packageQuantity === "string" || item.packageQuantity === null) &&
    (!("packageUnit" in item) || typeof item.packageUnit === "string" || item.packageUnit === null));
}
