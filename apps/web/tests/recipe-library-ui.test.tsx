import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import RecipeLibrary, { filterRecipes, isRecipeReadyToCook } from "@/components/RecipeLibrary";
import RecipeCard from "@/components/RecipeCard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

type RecipeSummary = Parameters<typeof filterRecipes>[0][number];

function recipe(id: string, name: string, mealType: RecipeSummary["mealType"], ingredient: string): RecipeSummary {
  return {
    id,
    name,
    mealType,
    description: null,
    updatedAt: "2026-11-01T00:00:00.000Z",
    imageUrl: null,
    timeMinutes: 20,
    isFavorite: false,
    ingredients: [{ name: ingredient, quantity: "1", unit: null }],
  };
}

describe("recipe library UI", () => {
  it("opens a recipe from the full card while keeping its action separate", () => {
    const markup = renderToStaticMarkup(<RecipeCard id="r1" name="Soup" imageUrl={null} timeMinutes={20} availability="1/2 ingredients available" actions={<button type="button">Favorite</button>} />);
    expect(markup).toContain('href="/recipes/r1"');
    expect(markup).toContain("after:inset-0");
    expect(markup).toContain("1/2 ingredients available");
    expect(markup).toContain("Favorite</button>");
  });

  it("renders all recipe filter choices as accessible buttons", () => {
    const markup = renderToStaticMarkup(<RecipeLibrary />);

    expect(markup).toContain('aria-label="Filter recipes"');
    for (const label of ["All recipes", "breakfast", "lunch", "dinner", "snack", "dessert", "favorites", "Ready to cook"]) {
      expect(markup).toContain(`>${label}</button>`);
    }
  });

  it("composes meal type and ingredient search, including untagged recipes in all", () => {
    const recipes = [
      recipe("1", "Oat bowl", "breakfast", "Oats"),
      recipe("2", "Tomato toast", "lunch", "Tomato"),
      recipe("3", "Tomato soup", "dinner", "Tomato"),
      recipe("4", "Tomato snack", null, "Tomato"),
    ];

    expect(filterRecipes(recipes, " tomato ", "lunch").map((item) => item.id)).toEqual(["2"]);
    expect(filterRecipes(recipes, "tomato", "all").map((item) => item.id)).toEqual(["2", "3", "4"]);
    expect(filterRecipes(recipes, "", "breakfast").map((item) => item.id)).toEqual(["1"]);
  });

  it("filters desserts and favorite recipes alongside search", () => {
    const recipes = [
      recipe("1", "Chocolate cake", "dessert", "Chocolate"),
      { ...recipe("2", "Berry tart", "dessert", "Berries"), isFavorite: true },
      { ...recipe("3", "Berry oats", "breakfast", "Berries"), isFavorite: true },
    ];

    expect(filterRecipes(recipes, "", "dessert").map((item) => item.id)).toEqual(["1", "2"]);
    expect(filterRecipes(recipes, "", "favorites").map((item) => item.id)).toEqual(["2", "3"]);
    expect(filterRecipes(recipes, "berry", "favorites").map((item) => item.id)).toEqual(["2", "3"]);
    expect(filterRecipes(recipes, "chocolate", "favorites")).toEqual([]);
  });

  it("only marks recipes ready when every ingredient has a comparable pantry amount", () => {
    const oats = recipe("1", "Oat bowl", "breakfast", "Oats");
    const pantry = [{ id: "p1", name: "Oats", quantity: "2", unit: null }];
    expect(isRecipeReadyToCook(oats, pantry)).toBe(true);
    expect(isRecipeReadyToCook({ ...oats, ingredients: [] }, pantry)).toBe(false);
    expect(isRecipeReadyToCook({ ...oats, ingredients: [{ name: "Oats", quantity: null, unit: null }] }, pantry)).toBe(false);
    expect(isRecipeReadyToCook({ ...oats, ingredients: [{ name: "Oats", quantity: "3", unit: null }] }, pantry)).toBe(false);
    expect(filterRecipes([oats, recipe("2", "Toast", "breakfast", "Bread")], "", "all", new Set(["1"]))
      .map((item) => item.id)).toEqual(["1"]);
  });
});
