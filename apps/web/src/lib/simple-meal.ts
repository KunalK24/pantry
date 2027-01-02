import { countUnits, type RecipeForGroceryList } from "@/lib/grocery-list";
import { parseIngredientDetails, titleCaseIngredientName } from "@/lib/ingredient-normalization";

type GroceryIngredient = RecipeForGroceryList["ingredients"][number];

const fractions: Readonly<Record<string, string>> = { "¼": "1/4", "½": "1/2", "¾": "3/4", "⅓": "1/3", "⅔": "2/3", "⅛": "1/8" };
/** Ways to measure a helping that recipes rarely use. */
const helpings = new Map(["scoop", "serving", "pinch", "dash", "splash"].flatMap((unit) =>
  [[unit, unit], [unit === "pinch" || unit.endsWith("sh") ? `${unit}es` : `${unit}s`, unit]] as const));
const amountAtEnd = /^(\D+?)\s+(\d[\d\s./]*(?:\s?\p{L}+)?)$/u;

function readAmount(text: string): GroceryIngredient | null {
  const details = parseIngredientDetails(text);
  if (!details.quantity) {
    return null;
  }
  const [first, ...rest] = details.normalizedName.split(" ");
  const unit = details.unit ? undefined : countUnits.get(first) ?? helpings.get(first);
  const name = unit ? rest.join(" ").replace(/^of /u, "") : details.normalizedName;
  // "1 cup" on its own names no food.
  return name && !(rest.length === 0 && /^(?:cups?|tbsps?|tsps?|oz|g|lbs?|ml)$/u.test(name))
    ? { ...details, name: titleCaseIngredientName(name), normalizedName: name, unit: unit ?? details.unit } : null;
}

/** Reads an ingredient as someone typed it, such as "yogurt", "1 cup yogurt" or "eggs 2". The amount is optional. */
export function readSimpleIngredient(typed: string): GroceryIngredient {
  const text = typed.trim()
    .replace(/(\d)?\s*([¼½¾⅓⅔⅛])/gu, (_, whole: string | undefined, fraction: string) => `${whole ? `${whole} ` : ""}${fractions[fraction]} `)
    .replace(/^(?:an?|one)\s+(?=\S)/iu, "1 ")
    .replace(/\s+/gu, " ");
  const ending = amountAtEnd.exec(text);
  return readAmount(text) ?? (ending && readAmount(`${ending[2]} ${ending[1]}`)) ?? { name: typed, quantity: null, unit: null };
}

/** Lets the grocery and pantry calculations read a meal without a recipe as if it were one. */
export function simpleMealRecipe({ id, name, ingredients }: { id: string; name: string; ingredients: string[] }): RecipeForGroceryList {
  return { id, name, servings: null, ingredients: ingredients.map(readSimpleIngredient) };
}
