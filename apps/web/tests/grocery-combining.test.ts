import { groceryItemText, type GroceryItem } from "@pantry/shared/grocery";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { calculateGroceryLines, combineCompatibleIngredientQuantities, formatIngredientQuantity, type PantryItemForGroceryList } from "@/lib/grocery-list";
import { buildGroceryListPreview } from "@/services/grocery-list-preview-service";

type Row = [name: string, quantity: string, unit?: string];
const recipe = (id: string, rows: Row[]) => ({
  id, name: id, ingredients: rows.map(([name, quantity, unit]) => ({ name, quantity, unit: unit ?? null })),
});

// Ingredient lines as real imports wrote them.
const burritoBowl = recipe("bowl", [
  ["Red Onion", "1/2"], ["Water", "1", "cup"], ["White Distilled Vinegar", "1", "cup"], ["Kosher Salt", "1", "Tbsp"],
  ["Long Grain White Rice", "3", "cups"], ["Water For Rice", "3", "cups"], ["Finely Chopped Cilantro", "2 1/2", "Tbsp"],
  ["Unsalted Butter", "2", "Tbsp"], ["Lime", "1"], ["Kosher Salt To Taste", "to taste"], ["Chipotle Peppers In Adobo", "1", "can"],
  ["Kosher Salt For Chicken", "2 1/2", "tsp"], ["Garlic, Grated", "4", "cloves"], ["Boneless, Skinless Chicken Thighs", "6"],
  ["Vegetable Oil Or Cooking Spray, For Greasing", "as needed"], ["Vegetable Oil, Or Cooking Spray", "3", "Tbsp"],
  ["White Onion", "1"], ["Serrano Pepper", "1"], ["Roma Tomato", "1"], ["Black Beans", "1", "can"], ["Chicken Stock", "1", "cup"],
  ["Garlic, Finely Chopped", "4", "cloves"], ["Corn On The Cob", "4"], ["Jalapeño Peppers", "2"], ["Red Onion, Finely Diced", "1/2"],
  ["Finely Chopped Cilantro For Relish", "2 1/2", "Tbsp"], ["Pepper", "to taste"], ["White Distilled Vinegar For Relish", "1-2", "Tbsp"],
  ["Mayonnaise", "1", "cup"], ["Onion Powder", "1/2", "teaspoon"], ["Garlic, Grated For Mayo", "8", "cloves"],
  ["Hot Sauce", "3 1/2", "Tbsp"], ["Freshly Grated Monterey Jack Cheese", "1 1/2", "cups"], ["Fresh Cilantro, To Garnish", "to taste"],
]);
const brisket = recipe("brisket", [
  ["Flat-Cut Beef Brisket, Fat Trimmed To ¼\" Thick", "1 1/2", "pound"], ["Garlic Cloves, Finely Grated", "4"],
  ["Fresh Lime Juice", "1/4", "cup"], ["Oyster Sauce", "1/4", "cup"], ["Soy Sauce", "2", "Tbsp."], ["Dark Brown Sugar", "2", "Tbsp."],
  ["Toasted Sesame Oil", "2", "tsp."], ["Vegetable Oil (for Grill)", "to taste"], ["Extra-Virgin Olive Oil", "333/1000", "cup"],
  ["Chopped Raw Peanuts", "333/1000", "cup"], ["Garlic Clove, Finely Grated", "1"], ["Toasted Sesame Seeds", "2", "tsp."],
  ["Crushed Red Pepper Flakes", "1", "tsp."], ["Fresh Lime Juice", "2", "Tbsp."], ["Honey", "2", "tsp."], ["Kosher Salt", "to taste"],
  ["Scallions (about 6), Thinly Sliced Into Matchsticks", "1", "bunch"], ["Cilantro, Torn Into Sprigs", "1/2", "bunch"],
]);
const cutlets = recipe("cutlets", [
  ["Boneless Pork Chops", "4"], ["Kosher Salt", "to taste"], ["All-Purpose Flour", "1/2", "cup"], ["Eggs", "2"], ["Panko", "2", "cups"],
  ["Scallions", "5"], ["Napa Cabbage Kimchi", "10", "oz."], ["Red Cabbage, Thinly Sliced", "1/2", "medium"],
  ["Unseasoned Rice Vinegar", "2", "Tbsp."], ["Sugar", "1", "tsp."], ["Vegetable Oil (for Frying)", "to taste"],
  ["Mayonnaise", "1/2", "cup"], ["Gochujang (korean Hot Pepper Paste)", "1", "Tbsp."],
]);
const recipes = [burritoBowl, brisket, cutlets];

function amounts(list: typeof recipes, pantry: PantryItemForGroceryList[] = []) {
  return Object.fromEntries(calculateGroceryLines(list, pantry, new Set())
    .map((line) => [line.name, [line.quantity, line.unit].filter(Boolean).join(" ")]));
}

describe("a grocery list from several imported recipes", () => {
  it("shows each ingredient once, with its amounts added together", () => {
    const lines = calculateGroceryLines(recipes, [], new Set());
    expect(new Set(lines.map((line) => line.name)).size).toBe(lines.length);
    expect(amounts(recipes)).toMatchObject({
      "Kosher Salt": "5 1/2 tsp",
      "Cilantro": "13 Tbsp",
      "Vegetable Oil": "3 Tbsp",
      "Garlic": "21 cloves",
      "Red Onion": "1",
      "Green Onion": "11",
      "Lime Juice": "6 Tbsp",
      "White Distilled Vinegar": "1 1/8 cup",
      "Mayonnaise": "1 1/2 cup",
      "Extra-Virgin Olive Oil": "1/3 cup",
      "Red Cabbage": "1/2",
    });
    expect(lines.find((line) => line.name === "Kosher Salt")?.recipeIds).toEqual(["bowl", "brisket", "cutlets"]);
  });

  it("has no warnings for amounts that are only to taste", () => {
    expect(calculateGroceryLines(recipes, [], new Set()).filter((line) => line.warning)).toEqual([]);
  });

  it("takes pantry stock off the combined need, whatever the wording", () => {
    const pantry = [
      { id: "salt", name: "Kosher Salt", quantity: "1", unit: "cup" },
      { id: "garlic", name: "Garlic Cloves", quantity: "10", unit: null },
      { id: "limes", name: "Limes", quantity: "3", unit: null },
      { id: "scallions", name: "Scallions", quantity: "5", unit: null },
    ];
    const result = amounts(recipes, pantry);
    expect(result).not.toHaveProperty("Kosher Salt");
    expect(result).not.toHaveProperty("Lime");
    expect(result).toMatchObject({ "Garlic": "11 cloves", "Green Onion": "6" });
  });
});

describe("amounts on a combined line", () => {
  it.each<[string, Row[], string]>([
    ["spoons become cups when that is an easy amount", [["Milk", "2", "tbsp"], ["Milk", "1/4", "cup"], ["Milk", "2", "tbsp"]], "1/2 cup"],
    ["spoons stay spoons when cups are awkward", [["Milk", "1", "tsp"], ["Milk", "2", "tsp"]], "1 Tbsp"],
    ["a single amount stays as written", [["Oil", "7", "teaspoon"]], "7 teaspoon"],
    ["butter sticks count as half a cup", [["Butter", "1", "cup"], ["Sticks butter, softened", "1"]], "1 1/2 cup"],
    ["weights stay apart from volumes for unknown products", [["Farro", "1", "cup"], ["Farro", "200", "g"]], "200 g + 1 cup"],
    ["known products add weights and volumes", [["Rice", "1", "cup"], ["Rice", "200", "g"]], "385 g"],
    ["unclear amounts are kept as written", [["Mint", "1", "bunch"], ["Mint", "a few leaves"]], "1 bunch + a few leaves"],
  ])("%s", (_, rows, expected) => {
    expect(Object.values(amounts([recipe("a", rows)]))).toEqual([expected]);
  });

  it.each([
    ["333/1000", "1/3"], ["0.33", "1/3"], ["0.667", "2/3"], ["0.66", "2/3"], ["1.333", "1 1/3"], ["0.1667", "1/6"],
    ["0.35", "0.35"], ["0.375", "3/8"], ["0.3", "0.3"], ["333", "333"],
    ["1 17/20", "1.85"], ["1.85", "1.85"], ["1/12", "1/12"], ["1/16", "1/16"], ["1/1000000", "1/1000000"],
  ])("reads %s as %s", (saved, expected) => {
    expect(formatIngredientQuantity(saved)).toBe(expected);
  });

  it("keeps a weighed amount as it was, and adds weights as decimals", () => {
    expect(formatIngredientQuantity("1.67", "lb")).toBe("1.67");
    expect(formatIngredientQuantity("1.67", "cup")).toBe("1 2/3");
    expect(combineCompatibleIngredientQuantities("1.67", "lb", "0.19", "lb")).toBe("1.86");
    expect(combineCompatibleIngredientQuantities("1", "lb", "200", "g")).toBe("1.441");
  });

  it("keeps a long combined amount short enough to save", () => {
    const notes = ["a", "b", "c"].map((letter): Row => ["Mint", `${letter} ${"handful or so ".repeat(4)}`.trim()]);
    const [line] = calculateGroceryLines([recipe("a", [["Mint", "1", "bunch"], ...notes])], [], new Set());
    expect(line.quantity).toMatch(/^1 bunch \+ a .* \+ more$/u);
    expect(line.quantity.length).toBeLessThanOrEqual(100);
  });

  it("writes open amounts after the name", () => {
    const item = { name: "Kosher Salt", baseQuantity: "to taste", baseUnit: "", quantityOverride: null, unitOverride: null } as GroceryItem;
    expect(groceryItemText(item)).toBe("Kosher Salt: to taste");
    expect(groceryItemText({ ...item, baseQuantity: "2", baseUnit: "tsp" })).toBe("Kosher Salt: 2 tsp");
  });
});

describe("lists saved with separate rows", () => {
  const saved = (lineKey: string, name: string, values: Partial<GroceryItem> = {}): GroceryItem => ({
    lineKey, name, baseQuantity: "", baseUnit: "", quantityOverride: null, unitOverride: null,
    checked: false, dismissed: false, pantryItemId: null, ...values,
  });
  const input = {
    recipes: [{ recipeId: "bowl", source: "MANUAL" as const }], selectedPantryItemIds: [], importedWeeklyPlanId: null,
  };
  const saltRows = (first: Partial<GroceryItem>, second: Partial<GroceryItem>) => [
    saved('computed:["kosher salt","ml"]', "Kosher Salt", first),
    saved('computed:["kosher salt for chicken","ml"]', "Kosher Salt For Chicken", second),
  ];
  const saltAfter = (items: GroceryItem[]) => buildGroceryListPreview({ items }, [burritoBowl], [], input)
    .snapshot.items.find((item) => item.name === "Kosher Salt");

  it("ticks or removes the combined line only when every old row was", () => {
    expect(saltAfter(saltRows({ checked: true }, { checked: true }))).toMatchObject({ checked: true, dismissed: false });
    expect(saltAfter(saltRows({ checked: true }, {}))).toMatchObject({ checked: false, dismissed: false });
    expect(saltAfter(saltRows({ checked: true }, { dismissed: true }))).toMatchObject({ checked: true, dismissed: false });
    expect(saltAfter(saltRows({ dismissed: true }, { dismissed: true }))).toMatchObject({ dismissed: true });
  });

  it("keeps the edits of a row that only changed its ID", () => {
    const [lime] = buildGroceryListPreview({ items: [
      saved('computed:["lime",""]', "Lime", { baseQuantity: "1", quantityOverride: "4", checked: true }),
    ] }, [burritoBowl], [], input).snapshot.items.filter((item) => item.name === "Lime");
    expect(lime).toMatchObject({ lineKey: 'recipe:["lime"]', quantityOverride: "4", checked: true });
  });
});
