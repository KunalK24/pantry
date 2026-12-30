import type { GroceryItem } from "@pantry/shared/grocery";
import { shouldCheckAtHome } from "@pantry/shared/grocery";
import { isIngredientAvailabilityResponse, isRecipeSummary } from "@pantry/shared/recipe";
import { assumedStaplesText } from "@pantry/shared/staples";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  staple: { findMany: vi.fn(), count: vi.fn(), createMany: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

import { calculateCookingPreview } from "@/lib/cooking";
import {
  calculateIngredientAvailability, calculateRecipeRecommendations, indexPantry, isStapleName, summarizeRecipeAvailability,
  type PantryItemForGroceryList, type RecipeForGroceryList,
} from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { buildGroceryListPreview } from "@/services/grocery-list-preview-service";
import { addStaple, getStapleNames, listStaples, removeStaple, StapleLimitError } from "@/services/staple-service";

const staples = (...names: string[]) => new Set(names.map((name) => identifyIngredient(name).normalizedName));
const line = (name: string, quantity: string | null = null, unit: string | null = null) => ({ name, quantity, unit });
const recipe = (...ingredients: RecipeForGroceryList["ingredients"]): RecipeForGroceryList => ({ id: "recipe", name: "Dinner", ingredients });
const item = (name: string, quantity: string | null, unit: string | null): PantryItemForGroceryList => ({ id: `pantry-${name}`, name, quantity, unit });

beforeEach(() => {
  vi.resetAllMocks();
  db.staple.findMany.mockResolvedValue([]);
  db.staple.count.mockResolvedValue(0);
});

describe("staple names", () => {
  const covers = (staple: string, ingredient: string) => isStapleName(identifyIngredient(ingredient).normalizedName, staples(staple));

  it.each([
    ["Salt", "salt, to taste"], ["Salt", "table salt"], ["Black Pepper", "freshly ground black pepper"], ["Black Pepper", "pepper"],
    ["Vegetable Oil", "neutral oil"], ["Olive Oil", "olive oil, divided"], ["Flour", "all-purpose flour"],
  ])("%s covers %s", (staple, ingredient) => {
    expect(covers(staple, ingredient)).toBe(true);
  });

  it.each([
    ["Salt", "salted butter"], ["Salt", "kosher salt"], ["Salt", "garlic salt"], ["Oil", "sesame oil"], ["Oil", "olive oil"],
    ["Olive Oil", "extra virgin olive oil"], ["Black Pepper", "bell pepper"], ["Black Pepper", "red pepper flakes"], ["Butter", "peanut butter"],
  ])("%s does not cover %s", (staple, ingredient) => {
    expect(covers(staple, ingredient)).toBe(false);
  });

  it("covers salt and pepper on one line only when both are staples", () => {
    const name = identifyIngredient("Salt and freshly ground black pepper").normalizedName;
    expect(isStapleName(name, staples("Salt", "Black Pepper"))).toBe(true);
    expect(isStapleName(name, staples("Salt"))).toBe(false);
    expect(isStapleName(name, staples())).toBe(false);
  });
});

describe("recipes with staples", () => {
  const pasta = recipe(line("Pasta", "200", "g"), line("Salt", "1", "tsp"), line("Olive oil", "2", "tbsp"));
  const pantryItems = [item("Pasta", "500", "g")];

  it("changes nothing until a staple is chosen", () => {
    const summary = summarizeRecipeAvailability(pasta, indexPantry(pantryItems));
    expect(summary).toMatchObject({ available: 1, total: 3, isReady: false });
    expect(summary).not.toHaveProperty("assumed");
  });

  it("makes a recipe ready and says how much was assumed", () => {
    const pantry = indexPantry(pantryItems, staples("Salt", "Olive Oil"));
    expect(summarizeRecipeAvailability(pasta, pantry)).toMatchObject({ available: 3, total: 3, isReady: true, assumed: 2, neededCount: 0, needs: [] });
    const rows = calculateIngredientAvailability(pasta, pantry);
    expect(rows[0]).toMatchObject({ status: "full", availableQuantity: "500" });
    expect(rows[0]).not.toHaveProperty("isAssumed");
    expect(rows[1]).toMatchObject({ status: "full", isAssumed: true, availableQuantity: null, remainingQuantity: null });
    expect(isIngredientAvailabilityResponse({ ingredients: rows, available: 3, total: 3 })).toBe(true);
  });

  it("uses the pantry amount when there is enough, and assumes the rest when there is not", () => {
    const chosen = staples("Olive Oil");
    const enough = calculateIngredientAvailability(pasta, indexPantry([item("Olive oil", "1", "cup")], chosen))[2];
    expect(enough).toMatchObject({ status: "full", availableQuantity: "16" });
    expect(enough).not.toHaveProperty("isAssumed");
    expect(calculateIngredientAvailability(pasta, indexPantry([item("Olive oil", "1", "tbsp")], chosen))[2])
      .toMatchObject({ status: "full", isAssumed: true });
    expect(calculateIngredientAvailability(recipe(line("Salt", "a pinch")), indexPantry([], staples("Salt")))[0])
      .toMatchObject({ status: "full", isAssumed: true });
  });

  it("counts staples in recommendations but never suggests a recipe for its staples alone", () => {
    const cake = { ...recipe(line("Chocolate", "200", "g"), line("Salt", "1", "tsp")), id: "cake", name: "Cake" };
    const popcorn = { ...recipe(line("Salt"), line("Olive oil")), id: "popcorn", name: "Dip" };
    const found = calculateRecipeRecommendations([pasta, cake, popcorn], indexPantry(pantryItems, staples("Salt", "Olive Oil")), [], new Set());
    expect(found.map(({ recipe: { id } }) => id).sort()).toEqual(["popcorn", "recipe"]);
    expect(found.find(({ recipe: { id } }) => id === "recipe"))
      .toMatchObject({ pantryCoveredNames: ["Olive Oil", "Pasta", "Salt"], assumedNames: ["Olive Oil", "Salt"], missingNames: [] });
  });

  it("accepts summaries from servers with and without staples", () => {
    const base = { id: "r", name: "R", description: null, mealType: null, timeMinutes: null, servings: null, isFavorite: false, imageUrl: null, ingredientCount: 3 };
    const availability = summarizeRecipeAvailability(pasta, indexPantry(pantryItems, staples("Salt")));
    expect(isRecipeSummary({ ...base, availability })).toBe(true);
    expect(isRecipeSummary({ ...base, availability: { ...availability, assumed: undefined } })).toBe(true);
    expect(isRecipeSummary({ ...base, availability: { ...availability, assumed: "1" } })).toBe(false);
    expect([assumedStaplesText(undefined), assumedStaplesText(1), assumedStaplesText(2)]).toEqual([null, "Assumes 1 staple", "Assumes 2 staples"]);
  });
});

describe("grocery lists with staples", () => {
  const stew = recipe(line("Beef", "1", "lb"), line("Olive oil", "2", "cups"), line("Salt", "to taste"));
  const input = { recipes: [{ recipeId: "recipe", source: "MANUAL" as const }], selectedPantryItemIds: [] as string[], importedWeeklyPlanId: null };
  const preview = (saved: GroceryItem[] = [], recipes = stew, pantryItems: PantryItemForGroceryList[] = [], selectedPantryItemIds: string[] = []) =>
    buildGroceryListPreview({ items: saved }, [recipes], pantryItems, { ...input, selectedPantryItemIds }, staples("Salt", "Olive Oil"));
  const find = ({ snapshot, lines }: ReturnType<typeof preview>, name: string) => {
    const saved = snapshot.items.find((entry) => entry.name === name)!;
    return { saved, line: lines.find(({ id }) => id === saved.lineKey) };
  };

  it("keeps staples on the list as something to check at home, whatever the amount", () => {
    const result = preview();
    expect(result.snapshot.items.map(({ name }) => name)).toEqual(["Beef", "Olive Oil", "Salt"]);
    for (const [name, isChecked] of [["Beef", false], ["Olive Oil", true], ["Salt", true]] as const) {
      const { saved, line: calculated } = find(result, name);
      expect(shouldCheckAtHome(saved, calculated)).toBe(isChecked);
      expect(saved.dismissed).toBe(false);
    }
  });

  it("treats a staple as something to buy once the shopper sets an amount or adds it themselves", () => {
    const { saved, line: calculated } = find(preview(), "Olive Oil");
    expect(shouldCheckAtHome({ ...saved, quantityOverride: "1", unitOverride: "bottle" }, calculated)).toBe(false);
    const typed = { ...saved, lineKey: "custom:salt", name: "Salt" };
    expect(find({ ...preview([typed]), }, "Salt").line).toBeDefined();
    expect(preview([typed]).lines.find(({ id }) => id === "custom:salt")).not.toHaveProperty("isStaple");
    const chosen = preview([], stew, [item("Olive oil", "1", "tbsp")], ["pantry-Olive oil"]);
    expect(find(chosen, "Olive Oil").line).not.toHaveProperty("isStaple");
  });

  it("asks again when more is needed than the shopper said they had", () => {
    const { saved } = find(preview(), "Olive Oil");
    const removed = { ...saved, dismissed: true };
    expect(find(preview([removed]), "Olive Oil").saved.dismissed).toBe(true);
    const bigger = { ...stew, ingredients: [line("Olive oil", "5", "cups")] };
    expect(find(preview([removed], bigger), "Olive Oil").saved.dismissed).toBe(false);
  });
});

describe("cooking with staples", () => {
  const eggs = recipe(line("Eggs", "2"), line("Salt", "1", "tsp"), line("Chives", "1", "tbsp"));
  const once = { numerator: BigInt(1), denominator: BigInt(1) };

  it("does not report or subtract a staple that has no pantry item", () => {
    const result = calculateCookingPreview(eggs, [{ ...item("Eggs", "6", null), expiresOn: null }], once, staples("Salt"));
    expect(result.items.map(({ name }) => name)).toEqual(["Eggs"]);
    expect(result.missingNames).toEqual(["Chives"]);
  });

  it("still subtracts a staple that is in the pantry", () => {
    const result = calculateCookingPreview(eggs, [{ ...item("Salt", "3", "tsp"), expiresOn: null }], once, staples("Salt"));
    expect(result.items).toEqual([expect.objectContaining({ name: "Salt", remaining: { quantity: "2", unit: "tsp" } })]);
  });
});

describe("saved staples", () => {
  it("suggests common staples and adds none", async () => {
    expect(await listStaples("user")).toEqual({
      staples: [],
      suggestions: ["Salt", "Kosher Salt", "Sea Salt", "Black Pepper", "Olive Oil", "Extra Virgin Olive Oil", "Vegetable Oil"],
    });
    expect(db.staple.createMany).not.toHaveBeenCalled();
  });

  it("stops suggesting what was added, under any name", async () => {
    db.staple.findMany.mockResolvedValue([{ id: "1", name: "Pepper", normalizedName: "black pepper" }]);
    const result = await listStaples("user");
    expect(result.staples).toEqual([{ id: "1", name: "Pepper" }]);
    expect(result.suggestions).not.toContain("Black Pepper");
  });

  it.each([
    ["kosher salt", ["kosher salt"]], ["Salt and pepper", ["salt", "black pepper"]], ["salt, olive oil", ["salt", "olive oil"]], ["half and half", ["half and half"]],
  ])("saves %s for its owner", async (name, expected) => {
    await addStaple("user", name);
    const { data, skipDuplicates } = db.staple.createMany.mock.calls[0][0];
    expect(skipDuplicates).toBe(true);
    expect(data.map((entry: { normalizedName: string }) => entry.normalizedName)).toEqual(expected);
    expect(data.every((entry: { userId: string }) => entry.userId === "user")).toBe(true);
  });

  it("limits how many can be saved", async () => {
    db.staple.count.mockResolvedValue(100);
    await expect(addStaple("user", "Sugar")).rejects.toBeInstanceOf(StapleLimitError);
    expect(db.staple.createMany).not.toHaveBeenCalled();
  });

  it("only removes the person's own staple", async () => {
    await removeStaple("user", "staple");
    expect(db.staple.deleteMany).toHaveBeenCalledWith({ where: { id: "staple", userId: "user" } });
  });

  it("lets recipes load without staples when they cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.staple.findMany.mockRejectedValue(new Error("The table does not exist"));
    expect(await getStapleNames("user")).toEqual(new Set());
    await expect(listStaples("user")).rejects.toThrow();
  });
});
