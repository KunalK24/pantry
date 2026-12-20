import type { PantryItem } from "@pantry/shared/pantry";

function containsPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.trim().replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, "iu").test(text);
}

export function formatPantryItemDescription(item: PantryItem): string {
  const name = item.name.trim();
  const amount = [item.quantity, item.unit].filter(Boolean).join(" ");
  const nameHasAmount = amount !== "" && name.toLocaleLowerCase().startsWith(`${amount.toLocaleLowerCase()} `);
  const ingredientName = nameHasAmount ? name.slice(amount.length).trim() : name;
  const details = [item.brand, ...item.modifiers]
    .filter((detail): detail is string => Boolean(detail?.trim()))
    .filter((detail) => !containsPhrase(name, detail));
  const ingredient = [...details, ingredientName].join(" ");
  const phrase = !amount ? ingredient : `${amount}${item.unit && !nameHasAmount ? " of " : " "}${ingredient}`;
  const size = item.packageQuantity && item.packageUnit
    ? `${item.packageQuantity} ${item.packageUnit}`
    : null;
  return size && !containsPhrase(phrase, size) ? `${phrase} (${size} each)` : phrase;
}
