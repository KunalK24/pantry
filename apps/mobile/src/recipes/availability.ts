import type { IngredientAvailability } from "@pantry/shared/recipe";

export function availabilityNote(row: IngredientAvailability): string {
  if (row.status === "unknown") return "Pantry quantity or unit needs checking";
  const amount = (quantity: string | null) => [quantity ?? "0", row.unit?.trim()].filter(Boolean).join(" ");
  return row.status === "full"
    ? `In pantry: ${amount(row.availableQuantity)}`
    : `In pantry: ${amount(row.availableQuantity)} · Need ${amount(row.remainingQuantity)} more`;
}
