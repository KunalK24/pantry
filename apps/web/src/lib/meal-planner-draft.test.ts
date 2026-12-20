import { describe, expect, it } from "vitest";

import { duplicateMealAcrossDays, type PlannerDraftMeal } from "@/lib/meal-planner-draft";

const source: PlannerDraftMeal = {
  key: "original",
  recipeId: "recipe-1",
  dayOffset: 0,
  mealSlot: "dinner",
  plannedServings: null,
};

describe("duplicateMealAcrossDays", () => {
  it("copies a meal to multiple selected days without duplicating an existing slot", () => {
    const existing = { ...source, key: "existing", dayOffset: 2 };
    let nextKey = 0;
    const result = duplicateMealAcrossDays(
      [source, existing],
      source.key,
      [0, 1, 2, 3, 3, 7],
      () => `copy-${++nextKey}`,
    );

    expect(result.added).toBe(2);
    expect(result.meals.map((meal) => [meal.key, meal.dayOffset])).toEqual([
      ["original", 0], ["existing", 2], ["copy-1", 1], ["copy-2", 3],
    ]);
  });

  it("respects the weekly meal limit", () => {
    const result = duplicateMealAcrossDays([source], source.key, [1, 2, 3], () => "copy", 2);
    expect(result.added).toBe(1);
    expect(result.meals).toHaveLength(2);
  });
});
