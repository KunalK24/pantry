import { ingredientBank } from "@pantry/shared/ingredient-bank";
import { shelfLifeDays } from "@pantry/shared/shelf-life";
import { expect, it } from "vitest";

import { findBlockedText } from "@/lib/content-filter";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";

it("offers only names Pantry saves as they are shown", () => {
  for (const { name } of ingredientBank) {
    expect(titleCaseIngredientName(name)).toBe(name);
    expect(findBlockedText([{ kind: "food", text: name }]), name).toBeNull();
  }
});

it("does not guess a use-by date for cupboard foods that keep", () => {
  for (const name of ["Evaporated Milk", "Beef Jerky", "Chili Crisp", "Split Peas", "Crushed Tomatoes", "Coconut Cream", "Mac And Cheese"]) {
    expect(shelfLifeDays({ name }), name).toBeNull();
  }
  expect(shelfLifeDays({ name: "Frozen Mac And Cheese" })).toBe(90);
  expect(shelfLifeDays({ name: "Tomatoes" })).toBe(5);
});
