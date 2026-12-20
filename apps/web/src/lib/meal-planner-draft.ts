import type { MealSlot } from "@/lib/meal-slots";

export type PlannerDraftMeal = {
  key: string;
  recipeId: string;
  dayOffset: number;
  mealSlot: MealSlot | null;
  plannedServings: number | null;
};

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
    dayOffset !== source.dayOffset &&
    !meals.some((meal) =>
      meal.dayOffset === dayOffset &&
      meal.recipeId === source.recipeId &&
      meal.mealSlot === source.mealSlot,
    ),
  );
  const availableSlots = Math.max(0, maxMeals - meals.length);
  const additions = selectedDays.slice(0, availableSlots).map((dayOffset) => ({
    ...source,
    key: createKey(),
    dayOffset,
  }));

  return { meals: [...meals, ...additions], added: additions.length };
}
