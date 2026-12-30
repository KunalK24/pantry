import type { IngredientAvailability } from "@pantry/shared/recipe";

const styles = {
  full: "text-[#35644f]",
  partial: "text-[#8a6b2f]",
  missing: "text-[#9b4f40]",
  unknown: "text-[#69736b]",
} satisfies Record<IngredientAvailability["status"], string>;

const singularUnits: Readonly<Record<string, string>> = {
  cups: "cup", tablespoons: "tablespoon", teaspoons: "teaspoon",
  ounces: "ounce", pounds: "pound", grams: "gram",
  kilograms: "kilogram", milliliters: "milliliter", liters: "liter",
  pieces: "piece", cloves: "clove", cans: "can",
};

function amount(quantity: string | null, unit: string | null) {
  const label = unit?.trim() ?? "";
  const singular = quantity === "1" ? singularUnits[label.toLowerCase()] ?? label : label;
  return [quantity, singular].filter(Boolean).join(" ");
}

export function availabilityNote(row: IngredientAvailability): string {
  if (row.isAssumed) {
    return "One of your staples, so assumed on hand";
  }
  if (row.status === "unknown") {
    return "Pantry quantity or unit needs checking";
  }
  if (row.availableQuantity === null) {
    return row.status === "full" ? "On hand" : "Not in your pantry";
  }
  const available = amount(row.availableQuantity, row.unit);
  const remaining = amount(row.remainingQuantity ?? "0", row.unit);
  return row.status === "full"
    ? `In pantry: ${available}`
    : `In pantry: ${available} · Need ${remaining} more`;
}

export default function IngredientAvailabilityNote({ row }: { row: IngredientAvailability }) {
  return <span className={`text-xs font-semibold ${row.isAssumed ? styles.unknown : styles[row.status]}`}>{availabilityNote(row)}</span>;
}
