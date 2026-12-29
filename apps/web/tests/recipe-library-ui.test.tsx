import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import RecipeLibrary, { recipeListPath } from "@/components/RecipeLibrary";
import RecipeCard from "@/components/RecipeCard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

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
    for (const label of ["All recipes", "breakfast", "lunch", "dinner", "snack", "dessert", "favorites", "Shared with friends", "Ready to cook"]) {
      expect(markup).toContain(`>${label}</button>`);
    }
  });

  it("asks the server for each combination of filters", () => {
    expect(recipeListPath("", "all", false)).toBe("/api/recipes?view=summary");
    expect(recipeListPath(" tomato & basil ", "lunch", false))
      .toBe("/api/recipes?view=summary&q=tomato%20%26%20basil&mealType=lunch");
    expect(recipeListPath("", "favorites", true)).toBe("/api/recipes?view=summary&favorite=true&ready=true");
    expect(recipeListPath("", "shared", false)).toBe("/api/recipes?view=summary&shared=true");
  });
});
