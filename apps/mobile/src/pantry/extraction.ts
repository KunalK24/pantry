export type PantrySuggestion = { name: string; quantity?: string; unit?: string };
export type PantryExtractionResponse = { draft: { items: PantrySuggestion[] } };

export function isPantryExtractionResponse(value: unknown): value is PantryExtractionResponse {
  if (typeof value !== "object" || value === null || !("draft" in value)) return false;
  const draft = value.draft;
  if (typeof draft !== "object" || draft === null || !("items" in draft) || !Array.isArray(draft.items)) return false;
  return draft.items.length <= 100 && draft.items.every((item: unknown) =>
    typeof item === "object" && item !== null &&
    "name" in item && typeof item.name === "string" &&
    (!("quantity" in item) || typeof item.quantity === "string") &&
    (!("unit" in item) || typeof item.unit === "string"));
}
