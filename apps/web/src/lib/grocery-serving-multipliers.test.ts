import { describe, expect, it } from "vitest";
import { groceryRecipeMultipliers } from "@/lib/grocery-serving-multipliers";

describe("groceryRecipeMultipliers", () => {
  it("adds planned servings as fractions of a known recipe yield", () => {
    const result = groceryRecipeMultipliers([
      { recipeId: "a", plannedServings: 2 },
      { recipeId: "a", plannedServings: 3 },
    ], [{ id: "a", servings: 4 }]);
    expect(result.get("a")).toEqual({ numerator: BigInt(5), denominator: BigInt(4) });
  });

  it("keeps manual and legacy occurrences as one full batch", () => {
    const result = groceryRecipeMultipliers([
      { recipeId: "a", plannedServings: 2 },
      { recipeId: "a", plannedServings: null },
      { recipeId: "b", plannedServings: 3 },
    ], [{ id: "a", servings: 4 }, { id: "b", servings: null }]);
    expect(result.get("a")).toEqual({ numerator: BigInt(3), denominator: BigInt(2) });
    expect(result.get("b")).toEqual({ numerator: BigInt(1), denominator: BigInt(1) });
  });
});
