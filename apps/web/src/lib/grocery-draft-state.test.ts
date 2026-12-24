import type { GroceryItem } from "@pantry/shared/grocery";
import { describe, expect, it } from "vitest";

import { countRecipes, groceryDraftFingerprint, ticksSince, withManualRecipeCount, withSavedGroceryCheck, withTicks, type GroceryDraft } from "./grocery-draft-state";

function item(values: Partial<GroceryItem> = {}): GroceryItem {
  return {
    lineKey: "ingredient-1", name: "Flour", baseQuantity: "2", baseUnit: "cups",
    quantityOverride: null, unitOverride: null, checked: false, dismissed: false, pantryItemId: null, ...values,
  };
}

function draft(values: Partial<GroceryDraft> = {}): GroceryDraft {
  return { importedWeeklyPlanId: null, recipes: [{ recipeId: "recipe-1", source: "MANUAL" }], pantryItemIds: [], items: [item()], ...values };
}

describe("grocery draft changes", () => {
  it("does not mark recalculated pantry quantities as an edit", () => {
    expect(groceryDraftFingerprint(draft({ items: [item({ baseQuantity: "1", baseUnit: "cup" })] })))
      .toBe(groceryDraftFingerprint(draft()));
  });

  it("recognizes a reverted quantity and checkbox as clean", () => {
    const initial = groceryDraftFingerprint(draft());
    expect(groceryDraftFingerprint(draft({ items: [item({ quantityOverride: "3", checked: true })] }))).not.toBe(initial);
    expect(groceryDraftFingerprint(draft({ items: [item({ quantityOverride: null, checked: false })] }))).toBe(initial);
  });

  it("tracks manual items, recipes, pantry picks, and planned servings", () => {
    const initial = groceryDraftFingerprint(draft());
    const planned = (plannedServings: number) =>
      groceryDraftFingerprint(draft({ recipes: [{ recipeId: "recipe-1", source: "WEEKLY_PLAN", plannedServings }] }));
    expect(groceryDraftFingerprint(draft({ items: [item(), item({ lineKey: "custom:1", name: "Milk" })] }))).not.toBe(initial);
    expect(groceryDraftFingerprint(draft({ recipes: [] }))).not.toBe(initial);
    expect(groceryDraftFingerprint(draft({ pantryItemIds: ["pantry-1"] }))).not.toBe(initial);
    expect(planned(2)).not.toBe(planned(4));
  });

  it("clears a saved check while retaining an unsaved quantity edit", () => {
    const baseline = withSavedGroceryCheck(groceryDraftFingerprint(draft()), "ingredient-1", true);
    expect(groceryDraftFingerprint(draft({ items: [item({ checked: true })] }))).toBe(baseline);
    expect(groceryDraftFingerprint(draft({ items: [item({ checked: true, quantityOverride: "3" })] }))).not.toBe(baseline);
  });

  it("counts repeated recipes as separate batches", () => {
    expect(countRecipes([
      { recipeId: "pasta", source: "MANUAL" },
      { recipeId: "pasta", source: "WEEKLY_PLAN", plannedServings: 2 },
    ]).get("pasta")).toBe(2);
  });
});

describe("changing recipe batches", () => {
  const manual = (recipeId: string) => ({ recipeId, source: "MANUAL" as const, plannedServings: null });
  const planned = (recipeId: string) => ({ recipeId, source: "WEEKLY_PLAN" as const, plannedServings: 2 });
  const order = (recipes: { recipeId: string; source: string }[]) => recipes.map(({ recipeId, source }) => `${recipeId}:${source[0]}`);
  const list = [manual("a"), planned("b"), manual("c"), manual("a"), manual("d")];

  it("keeps every recipe in its place when adding a batch", () => {
    expect(order(withManualRecipeCount(list, "c", 2))).toEqual(["a:M", "b:W", "c:M", "c:M", "a:M", "d:M"]);
    expect(order(withManualRecipeCount(list, "e", 1))).toEqual([...order(list), "e:M"]);
  });

  it("removes the newest batches and leaves planned meals alone", () => {
    expect(order(withManualRecipeCount(list, "a", 1))).toEqual(["a:M", "b:W", "c:M", "d:M"]);
    expect(order(withManualRecipeCount(list, "b", 0))).toEqual(order(list));
    expect(withManualRecipeCount(list, "a", 2)).toEqual(list);
  });
});

describe("ticks that are still being saved", () => {
  const rice = item({ lineKey: "rice" });
  const oats = item({ lineKey: "oats", checked: true });

  it("shows a waiting tick over the saved one", () => {
    expect(withTicks([rice, oats], new Map([["rice", true], ["oats", false], ["gone", true]])).map(({ checked }) => checked))
      .toEqual([true, false]);
  });

  it("keeps ticks saved during a calculation, but lets the server untick an item whose amount grew", () => {
    const latest = [{ ...rice, checked: true }, oats];
    const calculated = [rice, { ...oats, baseQuantity: "4", checked: false }];
    expect(withTicks(calculated, ticksSince([rice, oats], latest)).map(({ checked }) => checked)).toEqual([true, false]);
  });
});
