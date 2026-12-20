import { describe, expect, it } from "vitest";

import { groceryDraftFingerprint, isOlderGroceryRevision, withSavedGroceryCheck } from "./grocery-draft-state";

const recipes = [{ recipeId: "recipe-1", source: "MANUAL" as const }];

describe("grocery draft changes", () => {
  it("does not mark recalculated pantry quantities as an edit", () => {
    const before = groceryDraftFingerprint(recipes, ["pantry-1"], [
      { id: "ingredient-1", name: "Flour", quantity: "2", unit: "cups" },
    ], {});
    const after = groceryDraftFingerprint(recipes, ["pantry-1"], [
      { id: "ingredient-1", name: "Flour", quantity: "1", unit: "cup" },
    ], {});

    expect(after).toBe(before);
  });

  it("recognizes a reverted quantity and checkbox as clean", () => {
    const lines = [{ id: "ingredient-1", name: "Flour", quantity: "2", unit: "cups" }];
    const initial = groceryDraftFingerprint(recipes, [], lines, {});
    const edited = groceryDraftFingerprint(recipes, [], lines, {
      "ingredient-1": { quantity: "3", unit: "cups", checked: true, dismissed: false },
    });
    const reverted = groceryDraftFingerprint(recipes, [], lines, {
      "ingredient-1": { quantity: "2", unit: "cups", checked: false, dismissed: false },
    });

    expect(edited).not.toBe(initial);
    expect(reverted).toBe(initial);
  });

  it("tracks manual items and recipe selections", () => {
    const initial = groceryDraftFingerprint([], [], [], {});
    expect(groceryDraftFingerprint([], [], [
      { id: "custom:1", name: "Milk", quantity: "1", unit: "carton" },
    ], {})).not.toBe(initial);
    expect(groceryDraftFingerprint(recipes, [], [], {})).not.toBe(initial);
  });

  it("tracks changed planned servings even when the recipe count stays the same", () => {
    const before = groceryDraftFingerprint([
      { recipeId: "recipe-1", source: "WEEKLY_PLAN", plannedServings: 2 },
    ], [], [], {});
    const after = groceryDraftFingerprint([
      { recipeId: "recipe-1", source: "WEEKLY_PLAN", plannedServings: 4 },
    ], [], [], {});
    expect(after).not.toBe(before);
  });

  it("ignores a detail response started before a successful save", () => {
    expect(isOlderGroceryRevision(1, 2)).toBe(true);
    expect(isOlderGroceryRevision(2, 2)).toBe(false);
    expect(isOlderGroceryRevision(3, 2)).toBe(false);
  });

  it("clears a saved check while retaining an unsaved quantity edit", () => {
    const lines = [{ id: "ingredient-1", name: "Flour", quantity: "2", unit: "cups" }];
    const initial = groceryDraftFingerprint(recipes, [], lines, {});
    const checkedBaseline = withSavedGroceryCheck(initial, "ingredient-1", true);
    expect(groceryDraftFingerprint(recipes, [], lines, {
      "ingredient-1": { quantity: "2", unit: "cups", checked: true, dismissed: false },
    })).toBe(checkedBaseline);
    expect(groceryDraftFingerprint(recipes, [], lines, {
      "ingredient-1": { quantity: "3", unit: "cups", checked: true, dismissed: false },
    })).not.toBe(checkedBaseline);
  });
});
