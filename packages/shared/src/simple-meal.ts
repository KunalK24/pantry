import { isCount, isNullableString, isObject, isStringList } from "./guards";
import type { RecipeAvailabilitySummary } from "./recipe";

/** A planned meal without a recipe, such as leftovers or takeout. */
export type SimpleMeal = {
  id: string;
  /** Days after Monday. */
  dayOffset: number;
  mealSlot: (typeof simpleMealSlots)[number] | null;
  name: string;
  /** Names only, and often none. */
  ingredients: string[];
  cookedMealId: string | null;
};

/** What someone fills in. */
export type SimpleMealText = Pick<SimpleMeal, "name" | "ingredients">;

/** One of today's simple meals on Home. */
export type HomeSimpleMeal = Omit<SimpleMeal, "dayOffset"> & { availability: Pick<RecipeAvailabilitySummary, "available" | "total" | "isReady" | "assumed"> };

const simpleMealSlots = ["breakfast", "lunch", "dinner", "snacks"] as const;

export const MAX_SIMPLE_MEAL_NAME = 120;
export const MAX_SIMPLE_MEAL_INGREDIENTS = 30;

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");

/** Adds what was typed, which can be several foods separated by commas. Foods already listed are skipped. */
export function addSimpleIngredients(ingredients: readonly string[], typed: string): string[] {
  const next = [...ingredients];
  for (const name of typed.split(/[,\n]/).map(tidy)) {
    if (name && next.length < MAX_SIMPLE_MEAL_INGREDIENTS && !next.some((other) => other.toLowerCase() === name.toLowerCase())) {
      next.push(name.slice(0, MAX_SIMPLE_MEAL_NAME));
    }
  }
  return next;
}

/** What to save from the form, with an ingredient still in the box counted too. Null without a name. */
export function simpleMealFrom(name: string, ingredients: readonly string[], typed: string): SimpleMealText | null {
  const cleanName = tidy(name);
  return cleanName ? { name: cleanName, ingredients: addSimpleIngredients(ingredients, typed) } : null;
}

/** An ID for a new meal. It only has to be unlike the others, so it need not be hard to guess. */
export function newSimpleMealId(): string {
  return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

export function ingredientCountText(count: number): string {
  return `${count} ${count === 1 ? "ingredient" : "ingredients"}`;
}

function hasMealDetails(value: Record<string, unknown>) {
  return typeof value.id === "string" && typeof value.name === "string" && isStringList(value.ingredients) &&
    isNullableString(value.cookedMealId) && (value.mealSlot === null || simpleMealSlots.some((slot) => slot === value.mealSlot));
}

export function isSimpleMeal(value: unknown): value is SimpleMeal {
  return isObject(value) && hasMealDetails(value) && isCount(value.dayOffset) && value.dayOffset <= 6;
}

export function isHomeSimpleMeal(value: unknown): value is HomeSimpleMeal {
  return isObject(value) && hasMealDetails(value) && isObject(value.availability) &&
    isCount(value.availability.available) && isCount(value.availability.total) && typeof value.availability.isReady === "boolean" &&
    (value.availability.assumed === undefined || isCount(value.availability.assumed));
}
