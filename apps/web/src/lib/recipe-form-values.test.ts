import { describe, expect, it } from "vitest";

import { initialIngredientRows, initialInstructionRows, isRecipeUnchanged, toRecipeBody, type RecipeFormValues } from "./recipe-form-values";

const opened: RecipeFormValues = {
  name: "Soup", description: "Warm", instructions: ["Chop.", "Simmer."], mealType: "dinner", timeMinutes: 30, servings: 4,
  ingredients: [
    { name: "Tomatoes", quantity: "2", unit: "can", brand: null, modifiers: ["diced"], packageQuantity: "400", packageUnit: "g" },
    { name: "Salt", quantity: "to taste", unit: "", brand: null, modifiers: [], packageQuantity: null, packageUnit: null },
  ],
};
const fields = {
  name: "Soup", description: "Warm", instructions: initialInstructionRows(opened), mealType: "dinner" as const,
  timeMinutes: "30", servings: "4", ingredients: initialIngredientRows(opened),
};

describe("isRecipeUnchanged", () => {
  it("is true for a recipe that was only opened", () => {
    expect(isRecipeUnchanged(toRecipeBody(fields), opened)).toBe(true);
    expect(isRecipeUnchanged(toRecipeBody({ ...fields, name: " Soup " }), opened)).toBe(true);
  });

  it("is false after any edit", () => {
    const [tomatoes, salt] = fields.ingredients;
    const edits: Partial<typeof fields>[] = [
      { name: "Stew" }, { description: "" }, { timeMinutes: "" }, { servings: "5" },
      { instructions: [...fields.instructions].reverse() },
      { ingredients: [salt, tomatoes] }, { ingredients: [tomatoes] },
      { ingredients: [{ ...tomatoes, quantity: "3" }, salt] },
      { ingredients: [{ ...tomatoes, modifiers: "" }, salt] },
      { ingredients: [{ ...tomatoes, packageQuantity: "500" }, salt] },
    ];
    for (const edit of edits) {
      expect(isRecipeUnchanged(toRecipeBody({ ...fields, ...edit }), opened), JSON.stringify(edit)).toBe(false);
    }
  });
});

it("leaves out steps that were left blank", () => {
  expect(toRecipeBody({ ...fields, instructions: [{ id: 0, text: " " }, { id: 1, text: "Stir." }] }).instructions).toEqual(["Stir."]);
  expect(toRecipeBody({ ...fields, instructions: [{ id: 0, text: "" }] }).instructions).toEqual([]);
});
