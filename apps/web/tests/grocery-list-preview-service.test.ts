import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getGroceryList: vi.fn(),
  listRecipes: vi.fn(),
  listPantryItems: vi.fn(),
  findPlan: vi.fn(),
}));

vi.mock("@/services/named-grocery-list-service", () => ({
  getGroceryList: mocks.getGroceryList,
  NamedGroceryListNotFoundError: class NamedGroceryListNotFoundError extends Error {},
}));
vi.mock("@/services/recipe-service", () => ({ listRecipes: mocks.listRecipes }));
vi.mock("@/services/pantry-item-service", () => ({ listPantryItems: mocks.listPantryItems }));
vi.mock("@/lib/prisma", () => ({ prisma: { weeklyPlan: { findFirst: mocks.findPlan } } }));

import {
  buildGroceryListPreview,
  GroceryListPreviewReferenceError,
  previewGroceryList,
} from "@/services/grocery-list-preview-service";

const soup = {
  id: "recipe-soup",
  name: "Soup",
  ingredients: [{ name: "Carrot", quantity: "1", unit: "cup" }],
};
const salad = {
  id: "recipe-salad",
  name: "Salad",
  ingredients: [{ name: "Carrot", quantity: "1", unit: "cup" }],
};
const manual = {
  lineKey: "custom:milk", name: "Milk", baseQuantity: "1", baseUnit: "carton",
  quantityOverride: null, unitOverride: null, checked: true, dismissed: false, pantryItemId: null,
  purchaseInstanceId: "purchase-milk", transferred: false,
};
const input = {
  recipes: [{ recipeId: soup.id, source: "MANUAL" as const }],
  selectedPantryItemIds: [],
  importedWeeklyPlanId: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getGroceryList.mockResolvedValue({ items: [] });
  mocks.listRecipes.mockResolvedValue([soup, salad]);
  mocks.listPantryItems.mockResolvedValue([]);
  mocks.findPlan.mockResolvedValue({ simpleMeals: [] });
});

describe("grocery list preview", () => {
  it("shows how matching pantry stock reduces a recipe requirement", () => {
    const result = buildGroceryListPreview({ items: [] }, [soup], [
      { id: "pantry-carrot", name: "Carrot", quantity: "1/2", unit: "cup" },
      { id: "pantry-salt", name: "Salt", quantity: "1", unit: "tsp" },
    ], input);

    expect(result.pantryCoverage).toEqual([expect.objectContaining({
      name: "Carrot", needed: "1 cup", covered: "1/2 cup", toBuy: "1/2 cup", review: false,
    })]);
  });

  it("asks for review when matching pantry stock has no comparable quantity", () => {
    const result = buildGroceryListPreview({ items: [] }, [soup], [
      { id: "pantry-carrot", name: "Carrot", quantity: null, unit: "cup" },
    ], input);

    expect(result.pantryCoverage).toEqual([expect.objectContaining({
      name: "Carrot", needed: "1 cup", covered: "Review", toBuy: "1 cup", review: true,
    })]);
  });

  it("uses the web calculator for repeated recipe preparations and keeps manual items", () => {
    const result = buildGroceryListPreview({ items: [manual] }, [soup, salad], [], {
      ...input,
      recipes: [input.recipes[0], { recipeId: soup.id, source: "WEEKLY_PLAN" }],
    });

    expect(result.snapshot.items).toEqual(expect.arrayContaining([manual]));
    expect(result.snapshot.items.find((item) => item.lineKey !== manual.lineKey))
      .toMatchObject({ name: "Carrot", baseQuantity: "2", baseUnit: "cup" });
    expect(result.recommendations[0]).toMatchObject({ recipeId: salad.id, groceryOverlapNames: ["Carrot"] });
  });

  it("scales planned servings exactly while legacy occurrences remain a full batch", () => {
    const yieldFour = { ...soup, servings: 4 };
    const result = buildGroceryListPreview({ items: [] }, [yieldFour], [], {
      ...input,
      recipes: [
        { recipeId: soup.id, source: "WEEKLY_PLAN", plannedServings: 2 },
        { recipeId: soup.id, source: "MANUAL" },
      ],
    });
    expect(result.snapshot.items[0]).toMatchObject({
      name: "Carrot", baseQuantity: "1 1/2", baseUnit: "cup",
    });
    expect(result.snapshot.recipes).toEqual([
      { recipeId: soup.id, source: "WEEKLY_PLAN", plannedServings: 2 },
      { recipeId: soup.id, source: "MANUAL" },
    ]);
  });

  it("combines fractional quantities for Unicode ingredient names through the shared web calculator", () => {
    const first = { id: "recipe-first", name: "First", ingredients: [{ name: "Crème fraîche", quantity: "1/3", unit: "cup" }] };
    const second = { id: "recipe-second", name: "Second", ingredients: [{ name: "CRÈME FRAÎCHE", quantity: "2/3", unit: "cup" }] };
    const result = buildGroceryListPreview({ items: [] }, [first, second], [], {
      ...input,
      recipes: [
        { recipeId: first.id, source: "MANUAL" },
        { recipeId: second.id, source: "MANUAL" },
      ],
    });
    expect(result.snapshot.items).toHaveLength(1);
    expect(result.snapshot.items[0].baseQuantity).toBe("1");
  });

  it("asks again about pantry stock when the needed amount grows", () => {
    const pantry = [{ id: "pantry-carrot", name: "Carrot", quantity: "1", unit: "kg" }];
    const initial = buildGroceryListPreview({ items: [] }, [soup], pantry, input);
    expect(initial.lines[0]).toMatchObject({ pantryCheck: "1 kg" });
    const enough = { ...initial.snapshot.items[0], dismissed: true };

    expect(buildGroceryListPreview({ items: [enough] }, [soup], pantry, input)
      .snapshot.items[0].dismissed).toBe(true);
    expect(buildGroceryListPreview({ items: [enough] }, [soup], pantry, {
      ...input, recipes: [input.recipes[0], input.recipes[0]],
    }).snapshot.items[0]).toMatchObject({ baseQuantity: "2", dismissed: false });
  });

  it("preserves a stable line's overrides and removal while resetting checkoff when its base changes", () => {
    const initial = buildGroceryListPreview({ items: [] }, [soup], [], input);
    const existing = {
      ...initial.snapshot.items[0], quantityOverride: "3", checked: true, dismissed: true,
    };
    const same = buildGroceryListPreview({ items: [existing] }, [soup], [], input);
    expect(same.snapshot.items[0]).toMatchObject({ quantityOverride: "3", checked: true, dismissed: true });

    const changed = buildGroceryListPreview({ items: [existing] }, [soup], [], {
      ...input, recipes: [input.recipes[0], input.recipes[0]],
    });
    expect(changed.snapshot.items[0]).toMatchObject({
      baseQuantity: "2", quantityOverride: "3", checked: false, dismissed: true,
    });
  });

  it("carries unsaved edits instead of the saved ones", () => {
    const initial = buildGroceryListPreview({ items: [] }, [soup, salad], [], input);
    const edited = { ...initial.snapshot.items[0], quantityOverride: "5", dismissed: true };
    const result = buildGroceryListPreview({ items: [manual] }, [soup, salad], [], { ...input, items: [edited] });
    expect(result.snapshot.items).toEqual([expect.objectContaining({ quantityOverride: "5", dismissed: true })]);
    // A removed item no longer counts toward recipe ideas.
    expect(initial.recommendations).toHaveLength(1);
    expect(result.recommendations).toEqual([]);
  });

  it("describes the pantry stock and recipes behind each line", () => {
    const result = buildGroceryListPreview({ items: [] }, [{ ...soup, servings: 4 }, salad], [
      { id: "pantry-carrot", name: "Carrot", quantity: "1/2", unit: "cup" },
    ], input);
    expect(result.lines[0]).toMatchObject({ name: "Carrot", pantryAmounts: ["1/2 cup"] });
    expect(result.recipes).toEqual([{ id: soup.id, name: "Soup", servings: 4 }]);
    expect(result.recipeCount).toBe(2);
  });

  it("describes the pantry stock for saved items the pantry now covers", () => {
    const saved = buildGroceryListPreview({ items: [] }, [soup], [], input).snapshot.items;
    const result = buildGroceryListPreview({ items: saved }, [soup], [
      { id: "pantry-carrot", name: "Carrot", quantity: "2", unit: "cup" },
    ], input);
    expect(result.lines).toEqual([]);
    expect(result.itemPantryAmounts).toEqual({ [saved[0].lineKey]: ["2 cup"] });
    const removed = saved.map((item) => ({ ...item, dismissed: true }));
    expect(buildGroceryListPreview({ items: removed }, [soup], [
      { id: "pantry-carrot", name: "Carrot", quantity: "2", unit: "cup" },
    ], input).itemPantryAmounts).toBeUndefined();
    // Lines already carry their own stock, so a fresh list sends nothing extra.
    expect(buildGroceryListPreview({ items: [] }, [soup], [], input).itemPantryAmounts).toBeUndefined();
  });

  it("rejects recipe and pantry IDs absent from the authenticated account's data", () => {
    expect(() => buildGroceryListPreview({ items: [] }, [soup], [], {
      ...input, recipes: [{ recipeId: "other-user-recipe", source: "MANUAL" }],
    })).toThrow(GroceryListPreviewReferenceError);
    expect(() => buildGroceryListPreview({ items: [] }, [soup], [], {
      ...input, selectedPantryItemIds: ["other-user-pantry-item"],
    })).toThrow(GroceryListPreviewReferenceError);
  });

  it("rejects a list not owned by the user, and reads only their own records", async () => {
    mocks.getGroceryList.mockResolvedValue(null);
    await expect(previewGroceryList("user-1", "other-list", input)).rejects.toThrow();
    expect(mocks.getGroceryList).toHaveBeenCalledWith("user-1", "other-list");
    expect(mocks.listRecipes).toHaveBeenCalledWith("user-1");
    expect(mocks.listPantryItems).toHaveBeenCalledWith("user-1");
  });

  it("rejects an imported plan not owned by the user", async () => {
    mocks.findPlan.mockResolvedValue(null);
    await expect(previewGroceryList("user-1", "list-1", {
      ...input, importedWeeklyPlanId: "other-plan",
    })).rejects.toThrow(GroceryListPreviewReferenceError);
    expect(mocks.findPlan).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "user-1", id: "other-plan" } }));
  });

  it("adds the ingredients of meals without a recipe from the imported week", async () => {
    mocks.listPantryItems.mockResolvedValue([{ id: "pantry-cheese", name: "Cheese", quantity: null, unit: null }]);
    mocks.findPlan.mockResolvedValue({ simpleMeals: [
      { id: "meal-1", name: "Grilled cheese", ingredients: ["Bread", "Cheese", "Carrot"] },
      { id: "meal-2", name: "Grilled cheese", ingredients: ["Bread", "Cheese", "Carrot"] },
    ] });

    const result = await previewGroceryList("user-1", "list-1", { ...input, importedWeeklyPlanId: "plan-1" });

    const line = (name: string) => result.lines.find((entry) => entry.name === name);
    expect(line("Bread")).toMatchObject({ recipeIds: ["meal-1"] });
    expect(line("Carrot")?.recipeIds).toEqual(expect.arrayContaining([soup.id, "meal-1"]));
    expect(result.snapshot.items.find(({ name }) => name === "Bread")).toMatchObject({ baseQuantity: "", baseUnit: "" });
    // The same meal on two days is listed once, and it is not one of their recipes.
    expect(result.simpleMeals).toEqual([{ id: "meal-1", name: "Grilled cheese" }]);
    expect(result.recipes.map(({ id }) => id)).toEqual([soup.id]);
    expect(result.recipeCount).toBe(2);
  });

  it("adds up amounts over the days a meal is planned, less what the pantry has", async () => {
    const week = Array.from({ length: 7 }, (_, day) => ({ id: `bowl-${day}`, name: "Yogurt bowl", ingredients: ["1 cup yogurt", "½ cup granola", "2 tbsp honey", "Cinnamon"] }));
    mocks.findPlan.mockResolvedValue({ simpleMeals: [...week, { id: "smoothie", name: "Smoothie", ingredients: ["2 cups yogurt", "a banana"] }] });
    mocks.listPantryItems.mockResolvedValue([{ id: "pantry-granola", name: "Granola", quantity: "1", unit: "cup" }]);

    const result = await previewGroceryList("user-1", "list-1", { ...input, recipes: [], importedWeeklyPlanId: "plan-1" });

    expect(result.snapshot.items.map(({ name, baseQuantity, baseUnit }) => [name, baseQuantity, baseUnit])).toEqual([
      ["Banana", "1", ""], ["Cinnamon", "", ""], ["Granola", "2 1/2", "cup"], ["Honey", "14", "tablespoon"], ["Yogurt", "9", "cup"],
    ]);
    expect(result.lines.filter(({ warning }) => warning)).toEqual([]);
    expect(result.simpleMeals?.map(({ name }) => name)).toEqual(["Yogurt bowl", "Smoothie"]);
  });

  it("fills a list from a week that has only meals without a recipe", async () => {
    mocks.findPlan.mockResolvedValue({ simpleMeals: [{ id: "meal-1", name: "Toast", ingredients: ["Bread"] }] });
    const result = await previewGroceryList("user-1", "list-1", { ...input, recipes: [], importedWeeklyPlanId: "plan-1" });
    expect(result.snapshot.items.map(({ name }) => name)).toEqual(["Bread"]);
  });
});
