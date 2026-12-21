import { describe, expect, it } from "vitest";

import { parseRecipeHtml, RecipeParseError } from "./recipe-parser";

const url = "https://example.com/bread";
const html = `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Bread",
  recipeIngredient: ["1 1/2 cups flour", "2 tbsp sugar", "¼ tsp salt"],
  recipeInstructions: ["Mix", "Bake"],
  totalTime: "PT45M",
  recipeCategory: "Breakfast",
})}</script>`;

describe("TypeScript recipe scraper", () => {
  it("maps real library output to a Pantry draft", async () => {
    await expect(parseRecipeHtml(url, html)).resolves.toEqual({
      name: "Bread",
      instructions: ["Mix", "Bake"],
      ingredients: [
        { name: "flour", quantity: "1 1/2", unit: "cups" },
        { name: "sugar", quantity: "2", unit: "tbsp" },
        { name: "salt", quantity: "¼", unit: "tsp" },
      ],
      mealType: "breakfast",
      timeMinutes: 45,
    });
  });

  it("preserves dessert as a meal type", async () => {
    await expect(parseRecipeHtml(url, html.replace('"recipeCategory":"Breakfast"', '"recipeCategory":"Dessert"')))
      .resolves.toMatchObject({ mealType: "dessert" });
  });

  it("preserves an explicit serving yield without guessing from item counts", async () => {
    const withYield = html.replace('"recipeCategory":"Breakfast"', '"recipeCategory":"Breakfast","recipeYield":"4 servings"');
    await expect(parseRecipeHtml(url, withYield)).resolves.toMatchObject({ servings: 4 });

    const withItems = html.replace('"recipeCategory":"Breakfast"', '"recipeCategory":"Breakfast","recipeYield":"12 cookies"');
    await expect(parseRecipeHtml(url, withItems)).resolves.not.toHaveProperty("servings");
  });

  it("removes existing step numbers and bullets without changing step order", async () => {
    const numberedHtml = html.replace(
      '"recipeInstructions":["Mix","Bake"]',
      '"recipeInstructions":["1. Mix","Step 2: Knead","• Bake"]',
    );

    await expect(parseRecipeHtml(url, numberedHtml)).resolves.toMatchObject({
      instructions: ["Mix", "Knead", "Bake"],
    });
  });

  it("rejects an amount it cannot read so the fallback can handle it", async () => {
    const incomplete = html.replace("1 1/2 cups flour", "Juice of 1 lemon");
    await expect(parseRecipeHtml(url, incomplete)).rejects.toBeInstanceOf(RecipeParseError);
  });

  it("keeps ingredients without an amount instead of failing the page", async () => {
    const unmeasured = html.replace(
      '"recipeIngredient":["1 1/2 cups flour","2 tbsp sugar","¼ tsp salt"]',
      '"recipeIngredient":["1 1/2 cups flour","Salt and pepper","Olive oil, to taste",""]',
    );
    await expect(parseRecipeHtml(url, unmeasured)).resolves.toMatchObject({
      ingredients: [
        { name: "flour", quantity: "1 1/2", unit: "cups" },
        { name: "Salt and pepper", quantity: "as needed" },
        { name: "Olive oil", quantity: "to taste" },
      ],
    });
  });

  it.each([
    ["1½ cups milk", { name: "milk", quantity: "1½", unit: "cups" }],
    ["1 ½ cups milk", { name: "milk", quantity: "1 ½", unit: "cups" }],
    ["⅔ cup milk", { name: "milk", quantity: "⅔", unit: "cup" }],
    ["1⁄2 cup milk", { name: "milk", quantity: "1⁄2", unit: "cup" }],
    ["500g flour", { name: "flour", quantity: "500", unit: "g" }],
  ])("reads the amount in %s", async (line, ingredient) => {
    const withLine = html.replace('"1 1/2 cups flour"', JSON.stringify(line));
    const parsed = await parseRecipeHtml(url, withLine);
    expect(parsed.ingredients[0]).toEqual(ingredient);
  });

  it("rejects oversized HTML before parsing", async () => {
    await expect(parseRecipeHtml(url, "x".repeat(1024 * 1024 + 1)))
      .rejects.toMatchObject({ code: "invalid_input" });
  });
});
