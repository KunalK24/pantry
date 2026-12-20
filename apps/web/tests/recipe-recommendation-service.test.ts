import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listRecipes: vi.fn(),
  listPantryItems: vi.fn(),
}));

vi.mock("@/services/recipe-service", () => ({ listRecipes: mocks.listRecipes }));
vi.mock("@/services/pantry-item-service", () => ({ listPantryItems: mocks.listPantryItems }));

import { listPantryRecipeRecommendations } from "@/services/recipe-recommendation-service";

const recipe = {
  id: "recipe-soup",
  name: "Tomato soup",
  ingredients: [
    { name: "Tomato", quantity: "2", unit: "whole" },
    { name: "Onion", quantity: "1", unit: "whole" },
  ],
};
const pantryItem = { id: "pantry-tomato", name: "Tomato", quantity: "2", unit: "whole" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listRecipes.mockResolvedValue([recipe]);
  mocks.listPantryItems.mockResolvedValue([pantryItem]);
});

describe("pantry recipe recommendations", () => {
  it("finds a pantry-only match before the user creates a grocery list", async () => {
    const result = await listPantryRecipeRecommendations("user-1");

    expect(mocks.listRecipes).toHaveBeenCalledWith("user-1");
    expect(mocks.listPantryItems).toHaveBeenCalledWith("user-1");
    expect(result).toMatchObject({ pantryCount: 1, recipeCount: 1 });
    expect(result.recommendations).toEqual([expect.objectContaining({
      recipeId: "recipe-soup",
      pantryCoveredNames: ["Tomato"],
      missingNames: ["Onion"],
      total: 2,
    })]);
    expect(result.ingredientAvailabilityByRecipe[recipe.id]).toMatchObject([
      { index: 0, name: "Tomato", status: "full", availableQuantity: "2", remainingQuantity: "0" },
      { index: 1, name: "Onion", status: "missing", availableQuantity: "0", remainingQuantity: "1" },
    ]);
  });

  it("distinguishes no pantry items from no saved recipes", async () => {
    mocks.listPantryItems.mockResolvedValue([]);
    expect(await listPantryRecipeRecommendations("user-1"))
      .toMatchObject({ pantryCount: 0, recipeCount: 1, recommendations: [] });

    mocks.listPantryItems.mockResolvedValue([pantryItem]);
    mocks.listRecipes.mockResolvedValue([]);
    expect(await listPantryRecipeRecommendations("user-1"))
      .toEqual({ pantryCount: 1, recipeCount: 0, recommendations: [], ingredientAvailabilityByRecipe: {} });
  });

  it("returns no matches when saved recipes have no pantry overlap", async () => {
    mocks.listPantryItems.mockResolvedValue([{ id: "pantry-carrot", name: "Carrot", quantity: "1", unit: "whole" }]);
    const result = await listPantryRecipeRecommendations("user-1");
    expect(result).toMatchObject({ pantryCount: 1, recipeCount: 1, recommendations: [] });
    expect(result.ingredientAvailabilityByRecipe[recipe.id]).toMatchObject([
      { status: "missing" },
      { status: "missing" },
    ]);
  });
});
