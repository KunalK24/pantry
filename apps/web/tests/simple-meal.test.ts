import { addSimpleIngredients, isSimpleMeal, newSimpleMealId, simpleMealFrom } from "@pantry/shared/simple-meal";
import { describe, expect, it } from "vitest";

import { readSimpleIngredient } from "@/lib/simple-meal";
import { weeklyPlanInputSchema } from "@/schemas/weekly-plan";

const meal = { id: newSimpleMealId(), dayOffset: 0, mealSlot: "dinner", name: "Leftovers", ingredients: [] };

describe("meals without a recipe", () => {
  it("adds foods separated by commas, skipping blanks and repeats", () => {
    expect(addSimpleIngredients(["Bread"], " cheese ,, bread,Butter ")).toEqual(["Bread", "cheese", "Butter"]);
    expect(addSimpleIngredients(Array.from({ length: 30 }, (_, index) => `Food ${index}`), "One more")).toHaveLength(30);
  });

  it("keeps an ingredient that was typed but not added, and needs a name", () => {
    expect(simpleMealFrom("  Grilled  cheese ", ["Bread"], "Cheese")).toEqual({ name: "Grilled cheese", ingredients: ["Bread", "Cheese"] });
    expect(simpleMealFrom("  ", ["Bread"], "")).toBeNull();
  });

  it.each([
    ["1 cup yogurt", "Yogurt", "1", "cup"],
    ["1½ cups of milk", "Milk", "1.5", "cup"],
    ["½ cup berries", "Berries", "0.5", "cup"],
    ["2 eggs", "Eggs", "2", null],
    ["eggs 2", "Eggs", "2", null],
    ["yogurt 1 cup", "Yogurt", "1", "cup"],
    ["a banana", "Banana", "1", null],
    ["2 slices bread", "Bread", "2", "slice"],
    ["a handful of berries", "Berries", "1", "handful"],
    ["1 scoop protein powder", "Protein Powder", "1", "scoop"],
    ["100g cheddar", "Cheddar", "100", "gram"],
  ])("reads the amount in %s", (typed, name, quantity, unit) => {
    expect(readSimpleIngredient(typed)).toMatchObject({ name, quantity, unit });
  });

  it.each(["Yogurt", "2% milk", "7up", "Apple", "1 cup", "2", "A"])("leaves %s as it was typed", (typed) => {
    expect(readSimpleIngredient(typed)).toEqual({ name: typed, quantity: null, unit: null });
  });

  it("makes IDs the server accepts, and different ones", () => {
    const ids = Array.from({ length: 200 }, newSimpleMealId);
    expect(new Set(ids).size).toBe(200);
    expect(weeklyPlanInputSchema.safeParse({ expectedRevision: null, meals: [], simpleMeals: ids.slice(0, 70).map((id) => ({ ...meal, id })) }).success).toBe(true);
  });

  it("counts them towards the week's 70 meals and refuses one without a name", () => {
    const save = (meals: object[], simpleMeals: object[]) => weeklyPlanInputSchema.safeParse({ expectedRevision: null, meals, simpleMeals }).success;
    const recipes = Array.from({ length: 70 }, (_, position) => ({ recipeId: "cm12345678901234567890123", dayOffset: 0, position, mealSlot: "dinner", plannedServings: null }));
    expect(save(recipes, [])).toBe(true);
    expect(save(recipes, [meal])).toBe(false);
    expect(save([], [meal, meal])).toBe(false);
    expect(save([], [{ ...meal, name: " " }])).toBe(false);
  });

  it("recognizes one from the server", () => {
    expect(isSimpleMeal({ ...meal, cookedMealId: null })).toBe(true);
    expect(isSimpleMeal({ ...meal, cookedMealId: null, mealSlot: "brunch" })).toBe(false);
  });
});
