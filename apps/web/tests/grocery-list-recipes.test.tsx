import type { GroceryRecipe } from "@pantry/shared/grocery";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import GroceryListRecipes from "@/components/grocery/GroceryListRecipes";

const recipes = [{ id: "bowl", name: "Burrito Bowl" }] as ComponentProps<typeof GroceryListRecipes>["recipes"];
const entry = (source: GroceryRecipe["source"]): GroceryRecipe => ({ recipeId: "bowl", source, plannedServings: null });
const render = (...sources: GroceryRecipe["source"][]) => renderToStaticMarkup(
  <GroceryListRecipes disabled={false} listId="list" occurrences={sources.map(entry)} onChangeCount={() => {}} recipes={recipes} />);
const removeButton = (html: string) => html.match(/<button[^>]*Remove one recipe batch[^>]*>/)?.[0];

describe("the recipes on a grocery list", () => {
  it("counts a planned meal, which only the meal plan can remove", () => {
    const html = render("WEEKLY_PLAN");
    expect(html).toContain('aria-label="1 recipe batch"');
    expect(html).toContain("From your meal plan");
    expect(removeButton(html)).toContain('disabled=""');
  });

  it("counts planned and added batches together", () => {
    const html = render("WEEKLY_PLAN", "MANUAL", "MANUAL");
    expect(html).toContain('aria-label="3 recipe batches"');
    expect(html).toContain("1 from your meal plan, 2 added here");
    expect(removeButton(html)).not.toContain('disabled=""');
  });

  it("says nothing about the meal plan for recipes added by hand", () => {
    expect(render("MANUAL")).not.toContain("meal plan");
  });
});
