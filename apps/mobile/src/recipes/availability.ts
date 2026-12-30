import type { IngredientAvailability } from "@pantry/shared/recipe";

export function availabilityNote(row: IngredientAvailability): string {
  if (row.isAssumed) return "One of your staples, so assumed on hand";
  if (row.status === "unknown") return "Pantry quantity or unit needs checking";
  if (row.availableQuantity === null) return row.status === "full" ? "On hand" : "Not in your pantry";
  const amount = (quantity: string | null) => [quantity ?? "0", row.unit?.trim()].filter(Boolean).join(" ");
  return row.status === "full"
    ? `In pantry: ${amount(row.availableQuantity)}`
    : `In pantry: ${amount(row.availableQuantity)} · Need ${amount(row.remainingQuantity)} more`;
}
