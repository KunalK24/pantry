import type { SimpleMealText } from "@pantry/shared/simple-meal";

import type { MealSlot } from "@/lib/meal-slots";

type DraftPlace = {
  /** Also the saved ID of a meal without a recipe. */
  key: string;
  dayOffset: number;
  mealSlot: MealSlot | null;
};

export type PlannerDraftRecipe = DraftPlace & { recipeId: string; plannedServings: number | null; simple?: undefined };
export type PlannerDraftMeal = PlannerDraftRecipe | (DraftPlace & { recipeId: null; plannedServings: null; simple: SimpleMealText });

/** The same food in the same slot of the same day. */
export function isPlannedAlready(meals: PlannerDraftMeal[], source: PlannerDraftMeal, dayOffset: number): boolean {
  return meals.some((meal) =>
    meal.dayOffset === dayOffset &&
    meal.mealSlot === source.mealSlot &&
    meal.recipeId === source.recipeId &&
    meal.simple?.name.toLowerCase() === source.simple?.name.toLowerCase(),
  );
}

export function duplicateMealAcrossDays(
  meals: PlannerDraftMeal[],
  sourceKey: string,
  dayOffsets: number[],
  createKey: () => string,
  maxMeals = 70,
): { meals: PlannerDraftMeal[]; added: number } {
  const source = meals.find((meal) => meal.key === sourceKey);
  if (!source) {
    return { meals, added: 0 };
  }

  const selectedDays = [...new Set(dayOffsets)].filter((dayOffset) =>
    Number.isInteger(dayOffset) && dayOffset >= 0 && dayOffset <= 6 &&
    dayOffset !== source.dayOffset && !isPlannedAlready(meals, source, dayOffset));
  const availableSlots = Math.max(0, maxMeals - meals.length);
  const additions = selectedDays.slice(0, availableSlots).map((dayOffset) => ({
    ...source,
    key: createKey(),
    dayOffset,
  }));

  return { meals: [...meals, ...additions], added: additions.length };
}
