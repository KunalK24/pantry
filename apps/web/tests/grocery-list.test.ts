import { describe, expect, it } from "vitest";

import {
  calculateGroceryLines,
  calculateIngredientAvailability as calculateIndexedIngredientAvailability,
  calculateRecipeAvailability as calculateIndexedRecipeAvailability,
  calculateRecipeRecommendations as calculateIndexedRecommendations,
  describePantryAmounts,
  formatIngredientQuantity,
  indexPantry,
  normalizeGroceryText,
  summarizeRecipeAvailability,
  type GroceryLineCalculation,
  type PantryItemForGroceryList,
  type RecipeForGroceryList,
} from "@/lib/grocery-list";

const calculateIngredientAvailability = (
  candidate: RecipeForGroceryList,
  pantry: PantryItemForGroceryList[],
) => calculateIndexedIngredientAvailability(candidate, indexPantry(pantry));

const calculateRecipeAvailability = (
  candidate: RecipeForGroceryList,
  pantry: PantryItemForGroceryList[],
) => calculateIndexedRecipeAvailability(candidate, indexPantry(pantry));

const calculateRecipeRecommendations = (
  recipes: RecipeForGroceryList[],
  pantry: PantryItemForGroceryList[],
  lines: GroceryLineCalculation[],
  selectedRecipeIds: ReadonlySet<string>,
) => calculateIndexedRecommendations(recipes, indexPantry(pantry), lines, selectedRecipeIds);

function recipe(
  id: string,
  ingredients: RecipeForGroceryList["ingredients"],
): RecipeForGroceryList {
  return { id, name: `Recipe ${id}`, ingredients };
}

function pantryItem(
  id: string,
  name: string,
  quantity: string | null,
  unit: string | null,
): PantryItemForGroceryList {
  return { id, name, quantity, unit };
}

function groceryLine(id: string, name: string): GroceryLineCalculation {
  return {
    id,
    name,
    quantity: "1",
    unit: "",
    recipeIds: [],
    calculation: "manual",
  };
}

describe("normalizeGroceryText", () => {
  it("trims, collapses whitespace, and lowercases without semantic normalization", () => {
    expect(normalizeGroceryText("  Olive\t  OIL\n")).toBe("olive oil");
    expect(normalizeGroceryText("Scallion")).toBe("scallion");
    expect(normalizeGroceryText("Green Onion")).toBe("green onion");
  });
});

describe("calculateGroceryLines quantity arithmetic", () => {
  it("scales a recipe by an exact fractional serving ratio", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Flour", quantity: "1/3", unit: "cup" }])],
      [],
      new Set(),
      new Map([["recipe-a", { numerator: BigInt(3), denominator: BigInt(2) }]]),
    );
    expect(line).toMatchObject({ quantity: "1/2", unit: "cup" });
  });
  it.each([
    ["2", "2"],
    ["1.5", "1 1/2"],
    ["0.50", "1/2"],
    ["3/4", "3/4"],
    ["1 1/2", "1 1/2"],
    ["7/4", "1 3/4"],
    ["0", "0"],
  ])("parses and simplifies %s", (quantity, expected) => {
    const lines = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Flour", quantity, unit: "cup" }])],
      [],
      new Set(),
    );

    if (expected === "0") {
      expect(lines).toEqual([]);
    } else {
      expect(lines[0]).toMatchObject({
        quantity: expected,
        calculation: "computed",
      });
    }
  });

  it("asks for nothing when a recipe gives no amount", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Flour", quantity: "  ", unit: null }])], [], new Set());
    expect(line).toMatchObject({ quantity: "", unit: "", calculation: "unresolved" });
    expect(line).not.toHaveProperty("warning");
  });

  it.each([
    "-1",
    "-1/2",
    "1/0",
    "1 1/0",
    "1 cup",
    "about 3",
    "one",
    ".5",
    "1.",
    "1/2 cup",
  ])("keeps invalid or free-form quantity %j unresolved", (quantity) => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Flour", quantity, unit: "cup" }])],
      [],
      new Set(),
    );

    expect(line).toMatchObject({
      quantity: quantity.trim(),
      calculation: "unresolved",
      warning: "This amount could not be compared with pantry stock.",
    });
  });

  it.each([
    ["6-8", "8", "2", "6"],
    ["1/2–3/4", "3/4", "1/2", "1/4"],
    ["1 1/2 - 2", "2", "1 1/2", "1/2"],
  ])("uses the maximum of recipe range %s for stock comparison", (quantity, maximum, stock, shortage) => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Tortillas", quantity, unit: null }])],
      [pantryItem("pantry-tortillas", "Tortillas", stock, null)],
      new Set(),
    );
    expect(line).toMatchObject({ quantity: shortage, calculation: "computed" });
    expect(calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Tortillas", quantity, unit: null }])],
      [],
      new Set(),
    )[0].quantity).toBe(maximum);
  });

  it("keeps reversed and malformed recipe ranges unresolved", () => {
    for (const quantity of ["8-6", "6-", "6-unknown"]) {
      expect(calculateGroceryLines(
        [recipe("recipe-a", [{ name: "Tortillas", quantity, unit: null }])],
        [], new Set(),
      )[0]).toMatchObject({ quantity, calculation: "unresolved" });
    }
  });

  it("checks recipe availability against the upper end of a range", () => {
    const tortillaRecipe = recipe("tortillas", [
      { name: "Tortillas", quantity: "6-8", unit: null },
    ]);
    expect(calculateRecipeAvailability(tortillaRecipe, [
      pantryItem("pantry-tortillas", "Tortillas", "6", null),
    ]).available).toBe(0);
    expect(calculateRecipeAvailability(tortillaRecipe, [
      pantryItem("pantry-tortillas", "Tortillas", "8", null),
    ]).available).toBe(1);
  });

  it("formats decimal ingredient quantities as exact fractions", () => {
    expect(formatIngredientQuantity("1.5")).toBe("1 1/2");
    expect(formatIngredientQuantity("0.125")).toBe("1/8");
    expect(formatIngredientQuantity("6-8")).toBe("6-8");
    expect(formatIngredientQuantity("to taste")).toBe("to taste");
    expect(formatIngredientQuantity(null)).toBeNull();
  });

  it("omits recipe water except sparkling and distilled water", () => {
    const lines = calculateGroceryLines([
      recipe("recipe-a", [
        { name: "Water", quantity: "2", unit: "cup" },
        { name: "Filtered Water", quantity: "1", unit: "cup" },
        { name: "Water, divided", quantity: "2", unit: "cup" },
        { name: "Water for boiling", quantity: "3", unit: "cup" },
        { name: "Water (divided)", quantity: "2", unit: "cup" },
        { name: "Water, plus more as needed", quantity: "2", unit: "cup" },
        { name: "Water Chestnuts", quantity: "1", unit: "can" },
        { name: "Sparkling Water", quantity: "1", unit: "bottle" },
        { name: "Distilled Water", quantity: "2", unit: "bottle" },
        { name: "Coconut Water", quantity: "1", unit: "bottle" },
      ]),
    ], [], new Set());
    expect(lines.map((line) => line.name)).toEqual(["Coconut Water", "Distilled Water", "Sparkling Water", "Water Chestnuts"]);
  });

  it("uses the stored pantry form when a recipe ingredient has preparation and brand text", () => {
    const [line] = calculateGroceryLines([
      recipe("recipe-a", [{
        name: "Aldi's Black Beans, roughly chopped",
        normalizedName: "black beans",
        quantity: "2",
        unit: "can",
      }]),
    ], [], new Set());
    expect(line).toMatchObject({ name: "Black Beans", quantity: "2" });
  });

  it("treats a null recipe quantity as unresolved", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Salt", quantity: null, unit: null }])],
      [],
      new Set(),
    );

    expect(line).toMatchObject({ quantity: "", calculation: "unresolved" });
  });

  it("aggregates normalized ingredients across recipes and subtracts pantry once", () => {
    const lines = calculateGroceryLines(
      [
        recipe("recipe-b", [
          { name: " FLOUR ", quantity: "1/2", unit: " Cup " },
        ]),
        recipe("recipe-a", [{ name: "Flour", quantity: "1", unit: "cup" }]),
      ],
      [pantryItem("pantry-flour", "flour", "1/2", "CUP")],
      new Set(),
    );

    expect(lines).toEqual([
      expect.objectContaining({
        name: "Flour",
        quantity: "1",
        unit: "Cup",
        recipeIds: ["recipe-a", "recipe-b"],
        calculation: "computed",
      }),
    ]);
  });

  it.each(["1 1/2", "2"])(
    "omits a line when pantry stock %s equals or exceeds the requirement",
    (quantity) => {
      expect(
        calculateGroceryLines(
          [
            recipe("recipe-a", [
              { name: "Flour", quantity: "1 1/2", unit: "cup" },
            ]),
          ],
          [pantryItem("pantry-flour", "Flour", quantity, "cup")],
          new Set(),
        ),
      ).toEqual([]);
    },
  );

  it.each([null, "", "to taste"])(
    "does not subtract missing or unparseable pantry stock %j",
    (quantity) => {
      const [line] = calculateGroceryLines(
        [recipe("recipe-a", [{ name: "Salt", quantity: "2", unit: "tsp" }])],
        [pantryItem("pantry-salt", "Salt", quantity, "tsp")],
        new Set(),
      );

      expect(line.quantity).toBe("2");
    },
  );

  it("aggregates duplicate normalized pantry names before subtracting", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Rice", quantity: "3", unit: "cup" }])],
      [
        pantryItem("pantry-a", " Rice ", "1/2", "cup"),
        pantryItem("pantry-b", "RICE", "1", " CUP "),
      ],
      new Set(),
    );

    expect(line.quantity).toBe("1 1/2");
  });

  it.each([
    ["integer", "2", 3, "1", "5"],
    ["decimal", "1.5", 2, "0.5", "2 1/2"],
    ["fraction", "3/4", 3, "1/4", "2"],
    ["mixed number", "1 1/2", 2, "1/2", "2 1/2"],
  ])(
    "multiplies a %s requirement before subtracting pantry stock",
    (_case, quantity, multiplier, pantryQuantity, expected) => {
      const [line] = calculateGroceryLines(
        [recipe("recipe-a", [{ name: "Flour", quantity, unit: "cup" }])],
        [pantryItem("pantry-flour", "Flour", pantryQuantity, "cup")],
        new Set(),
        new Map([["recipe-a", multiplier]]),
      );

      expect(line.quantity).toBe(expected);
    },
  );

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])(
    "safely defaults invalid multiplier %s to one preparation",
    (multiplier) => {
      const [line] = calculateGroceryLines(
        [recipe("recipe-a", [{ name: "Egg", quantity: "2", unit: null }])],
        [pantryItem("pantry-egg", "Egg", "1", null)],
        new Set(),
        new Map([["recipe-a", multiplier]]),
      );

      expect(line.quantity).toBe("1");
    },
  );

  it("keeps one unresolved line, with nothing to verify, when a recipe is repeated", () => {
    const lines = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Salt", quantity: "to taste", unit: null },
        ]),
      ],
      [pantryItem("pantry-salt", "Salt", "20", null)],
      new Set(),
      new Map([["recipe-a", 3]]),
    );

    expect(lines).toEqual([
      expect.objectContaining({
        name: "Salt",
        quantity: "to taste",
        recipeIds: ["recipe-a"],
        calculation: "unresolved",
      }),
    ]);
    expect(lines[0]).not.toHaveProperty("warning");
  });

  it("asks to verify an unclear amount when a recipe is repeated", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Salt", quantity: "a little", unit: null }])], [], new Set(), new Map([["recipe-a", 3]]));
    expect(line).toMatchObject({
      quantity: "a little", warning: "3 preparations require manual quantity verification.",
    });
  });
});

describe("calculateGroceryLines matching and fallback behavior", () => {
  it("adds amounts that cannot be converted to the same line", () => {
    const lines = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Milk", quantity: "1", unit: "cup" },
          { name: "Milk", quantity: "2", unit: "tbsp" },
          { name: "Milk", quantity: "3", unit: null },
        ]),
      ],
      [pantryItem("pantry-milk", "Milk", "1", "CUP")],
      new Set(),
    );

    expect(lines.map(({ quantity, unit }) => ({ quantity, unit }))).toEqual([
      { quantity: "3 + 1/8 cup", unit: "" },
    ]);
  });

  it("matches singular and plural package units", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Beans", quantity: "2", unit: "cans" }])],
      [pantryItem("pantry-beans", "Beans", "1", "can")],
      new Set(),
    );

    expect(line.quantity).toBe("1");
  });

  it("matches predetermined ingredient aliases", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Scallion", quantity: "2", unit: null }])],
      [pantryItem("pantry-onion", "Green onion", "1", null)],
      new Set(),
    );

    expect(line).toMatchObject({ name: "Green Onion", quantity: "1" });
  });

  it("uses grocery-friendly display names for recipe prep descriptors", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "garlic, thinly sliced", quantity: "5", unit: "cloves" },
        ]),
      ],
      [],
      new Set(),
    );

    expect(line).toMatchObject({
      name: "Garlic",
      quantity: "5",
      unit: "cloves",
      calculation: "computed",
    });
  });

  it("uses grocery-friendly display names for unresolved recipe prep descriptors", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          {
            name: "freshly cracked black pepper",
            quantity: "to taste",
            unit: null,
          },
        ]),
      ],
      [],
      new Set(),
    );

    expect(line).toMatchObject({
      name: "Black Pepper",
      quantity: "to taste",
      unit: "",
      calculation: "unresolved",
    });
  });

  it("aggregates recipe prep variants under the stripped ingredient name", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "garlic, minced", quantity: "2", unit: "cloves" },
        ]),
        recipe("recipe-b", [
          { name: "garlic, thinly sliced", quantity: "3", unit: "cloves" },
        ]),
      ],
      [],
      new Set(),
    );

    expect(line).toMatchObject({
      name: "Garlic",
      quantity: "5",
      unit: "cloves",
      recipeIds: ["recipe-a", "recipe-b"],
      calculation: "computed",
    });
  });

  it("subtracts pantry stock using the stripped ingredient name", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "garlic, thinly sliced", quantity: "5", unit: "cloves" },
        ]),
      ],
      [pantryItem("pantry-garlic", "garlic", "2", "cloves")],
      new Set(),
    );

    expect(line).toMatchObject({
      name: "Garlic",
      quantity: "3",
      unit: "cloves",
      calculation: "computed",
    });
  });

  it("subtracts pantry stock with grocery count units in the pantry name", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "garlic, thinly sliced", quantity: "5", unit: "cloves" },
        ]),
      ],
      [pantryItem("pantry-garlic", "garlic cloves", "2", "cloves")],
      new Set(),
    );

    expect(line).toMatchObject({
      name: "Garlic",
      quantity: "3",
      unit: "cloves",
      calculation: "computed",
    });
  });

  it("matches singular package units across ingredient aliases", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Scallion", quantity: "2", unit: "bunches" },
        ]),
      ],
      [pantryItem("pantry-onion", "Green onion", "1", "bunch")],
      new Set(),
    );

    expect(line).toMatchObject({
      name: "Green Onion",
      quantity: "1",
      unit: "bunches",
    });
  });

  it("aggregates singular and plural aliases", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Scallion", quantity: "1", unit: "bunch" },
        ]),
        recipe("recipe-b", [
          { name: "green onions", quantity: "2", unit: "bunch" },
        ]),
      ],
      [],
      new Set(),
    );

    expect(line).toMatchObject({
      quantity: "3",
      recipeIds: ["recipe-a", "recipe-b"],
    });
  });

  it("combines descriptive and hyphenated wordings of one ingredient", () => {
    const lines = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Scallion", quantity: "1", unit: null },
          { name: "fresh scallions", quantity: "2", unit: null },
          { name: "green-onion", quantity: "3", unit: null },
        ]),
      ],
      [],
      new Set(),
    );

    expect(lines.map(({ name, quantity }) => ({ name, quantity }))).toEqual([
      { name: "Green Onion", quantity: "6" },
    ]);
  });

  it("combines unresolved amounts and never subtracts pantry stock", () => {
    const lines = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Salt", quantity: "to taste", unit: null },
        ]),
        recipe("recipe-b", [
          { name: " salt ", quantity: "one pinch", unit: null },
        ]),
      ],
      [pantryItem("pantry-salt", "Salt", "20", null)],
      new Set(),
    );

    expect(lines.map((line) => [line.quantity, line.recipeIds])).toEqual([
      ["one pinch", ["recipe-a", "recipe-b"]],
    ]);
    expect(lines.every((line) => line.calculation === "unresolved")).toBe(true);
  });

  it("lets a measured amount also cover what is only to taste", () => {
    const lines = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Salt", quantity: "2", unit: "tsp" },
          { name: "Salt", quantity: "to taste", unit: "tsp" },
        ]),
      ],
      [pantryItem("pantry-salt", "Salt", "1", "tsp")],
      new Set(),
    );

    expect(lines.map((line) => [line.calculation, line.quantity])).toEqual([
      ["computed", "1"],
    ]);
  });
});

describe("calculateGroceryLines pinned pantry sources", () => {
  it("merges a compatible pinned pantry item into a computed shortage", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Flour", quantity: "2", unit: "cup" }])],
      [pantryItem("pantry-flour", "Flour", "1", "cup")],
      new Set(["pantry-flour"]),
    );

    expect(line).toMatchObject({
      quantity: "1",
      pantryItemId: "pantry-flour",
      calculation: "computed",
    });
  });

  it("merges a compatible pinned pantry item with grocery count units in its name", () => {
    const [line] = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "garlic, thinly sliced", quantity: "5", unit: "cloves" },
        ]),
      ],
      [pantryItem("pantry-garlic", "garlic cloves", "2", "cloves")],
      new Set(["pantry-garlic"]),
    );

    expect(line).toMatchObject({
      name: "Garlic",
      quantity: "3",
      unit: "cloves",
      pantryItemId: "pantry-garlic",
      calculation: "computed",
    });
  });

  it("creates a blank manual line with a trimmed unit when no computed line matches", () => {
    const [line] = calculateGroceryLines(
      [],
      [pantryItem("pantry-oil", " Olive   Oil ", "1/2", " bottle ")],
      new Set(["pantry-oil"]),
    );

    expect(line).toEqual({
      id: expect.any(String),
      name: "Olive Oil",
      quantity: "",
      unit: "bottle",
      recipeIds: [],
      pantryItemId: "pantry-oil",
      calculation: "manual",
    });
  });

  it("keeps prep descriptors in manually selected pantry item names", () => {
    const [line] = calculateGroceryLines(
      [],
      [pantryItem("pantry-garlic", " garlic, thinly sliced ", "5", " cloves ")],
      new Set(["pantry-garlic"]),
    );

    expect(line).toEqual({
      id: expect.any(String),
      name: "Garlic",
      quantity: "",
      unit: "cloves",
      recipeIds: [],
      pantryItemId: "pantry-garlic",
      calculation: "manual",
    });
  });

  it("preserves pantry display names for manual pantry-only lines", () => {
    const [line] = calculateGroceryLines(
      [],
      [pantryItem("pantry-garlic", " garlic   cloves ", "2", " cloves ")],
      new Set(["pantry-garlic"]),
    );

    expect(line).toMatchObject({
      name: "Garlic",
      quantity: "",
      unit: "cloves",
      pantryItemId: "pantry-garlic",
      calculation: "manual",
    });
  });

  it("keeps a pinned item manual when pantry stock fully covers the recipe", () => {
    const [line] = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Flour", quantity: "1", unit: "cup" }])],
      [pantryItem("pantry-flour", "Flour", "1", "cup")],
      new Set(["pantry-flour"]),
    );

    expect(line).toMatchObject({
      quantity: "",
      recipeIds: [],
      pantryItemId: "pantry-flour",
      calculation: "manual",
    });
  });

  it("merges a pinned item into an unresolved requirement", () => {
    const lines = calculateGroceryLines(
      [
        recipe("recipe-a", [
          { name: "Salt", quantity: "to taste", unit: "tsp" },
        ]),
      ],
      [pantryItem("pantry-salt", "Salt", "1", "tsp")],
      new Set(["pantry-salt"]),
    );

    expect(lines.map((line) => line.calculation)).toEqual([
      "unresolved",
    ]);
    expect(lines[0]).toMatchObject({ quantity: "to taste", pantryItemId: "pantry-salt" });
  });

  it("merges a pinned pantry item whose unit cannot be compared", () => {
    const lines = calculateGroceryLines(
      [recipe("recipe-a", [{ name: "Milk", quantity: "2", unit: "cup" }])],
      [pantryItem("pantry-milk", "Milk", "1", "carton")],
      new Set(["pantry-milk"]),
    );

    expect(lines.map((line) => [line.calculation, line.unit])).toEqual([
      ["computed", "cup"],
    ]);
    expect(lines[0]).toMatchObject({ pantryItemId: "pantry-milk", pantryCheck: "1 carton" });
  });
});

describe("calculateGroceryLines stability", () => {
  it("returns deterministic IDs and user-friendly ordering", () => {
    const recipes = [
      recipe("recipe-b", [{ name: "Zucchini", quantity: "1", unit: null }]),
      recipe("recipe-a", [
        { name: "Apple", quantity: "to taste", unit: null },
        { name: "apple", quantity: "2", unit: null },
        { name: "Beans", quantity: "1", unit: "can" },
      ]),
    ];
    const pantry = [pantryItem("pantry-carrot", "Carrot", null, "bag")];
    const selected = new Set(["pantry-carrot"]);

    const first = calculateGroceryLines(recipes, pantry, selected);
    const second = calculateGroceryLines(recipes, pantry, selected);

    expect(second).toEqual(first);
    expect(new Set(first.map((line) => line.id)).size).toBe(first.length);
    expect(first.map((line) => [line.name, line.calculation])).toEqual([
      ["Apple", "computed"],
      ["Beans", "computed"],
      ["Carrot", "manual"],
      ["Zucchini", "computed"],
    ]);
  });

  it("uses stable computed IDs regardless of recipe input order", () => {
    const firstRecipe = recipe("recipe-a", [
      { name: "Flour", quantity: "1", unit: "cup" },
    ]);
    const secondRecipe = recipe("recipe-b", [
      { name: " flour ", quantity: "1/2", unit: " CUP " },
    ]);

    const forward = calculateGroceryLines(
      [firstRecipe, secondRecipe],
      [],
      new Set(),
    );
    const reversed = calculateGroceryLines(
      [secondRecipe, firstRecipe],
      [],
      new Set(),
    );

    expect(reversed).toEqual(forward);
  });
});

describe("calculateRecipeAvailability", () => {
  it("distinguishes full, partial, missing, unresolved, and unit-mismatched coverage", () => {
    const candidate = recipe("availability", [
      { name: "Eggs", quantity: "2", unit: null },
      { name: "Milk", quantity: "1", unit: "cup" },
      { name: "Flour", quantity: "2", unit: "cup" },
      { name: "Salt", quantity: "to taste", unit: null },
      { name: "Pepper", quantity: "1", unit: "tsp" },
    ]);
    const pantry = [
      pantryItem("eggs", " eggs ", "2", null),
      pantryItem("milk", "MILK", "1/2", "cup"),
      pantryItem("flour", "Flour", "2", "tbsp"),
      pantryItem("salt", "Salt", "10", null),
    ];

    expect(calculateRecipeAvailability(candidate, pantry)).toEqual({
      available: 2,
      total: 5,
      availableNames: ["Eggs", "Salt"],
    });
    expect(calculateRecipeAvailability(candidate, [])).toEqual({
      available: 0,
      total: 5,
      availableNames: [],
    });
  });

  it("aggregates duplicate requirements and pantry records by alias and exact unit", () => {
    const candidate = recipe("aliases", [
      { name: "Scallion", quantity: "1", unit: "bunch" },
      { name: " green onions ", quantity: "2", unit: "BUNCH" },
      { name: "Scallions", quantity: "1", unit: "cup" },
    ]);
    const almostEnough = [
      pantryItem("onion-a", "Green Onion", "1", "bunch"),
      pantryItem("onion-b", "scallions", "1 1/2", " BUNCH "),
      pantryItem("onion-c", "green onions", "1", "cup"),
    ];

    expect(calculateRecipeAvailability(candidate, almostEnough)).toEqual({
      available: 0,
      total: 1,
      availableNames: [],
    });

    expect(
      calculateRecipeAvailability(candidate, [
        ...almostEnough,
        pantryItem("onion-d", "Scallion", "1/2", "bunch"),
      ]),
    ).toEqual({
      available: 1,
      total: 1,
      availableNames: ["Green Onion"],
    });
  });

  it("makes a normalized name unavailable when any duplicate requirement is unresolved", () => {
    const candidate = recipe("mixed", [
      { name: "Salt", quantity: "1", unit: "tsp" },
      { name: " salt ", quantity: "several", unit: "tsp" },
    ]);

    expect(
      calculateRecipeAvailability(candidate, [
        pantryItem("salt", "Salt", "20", "tsp"),
      ]),
    ).toEqual({ available: 0, total: 1, availableNames: [] });
  });

  it("matches recipe prep descriptors against pantry stock", () => {
    const candidate = recipe("prep", [
      { name: "garlic, thinly sliced", quantity: "5", unit: "cloves" },
    ]);

    expect(
      calculateRecipeAvailability(candidate, [
        pantryItem("garlic", "garlic", "5", "cloves"),
      ]),
    ).toEqual({
      available: 1,
      total: 1,
      availableNames: ["Garlic"],
    });
  });

  it("matches pantry stock with grocery count units in the pantry name", () => {
    const candidate = recipe("prep", [
      { name: "garlic, thinly sliced", quantity: "5", unit: "cloves" },
    ]);

    expect(
      calculateRecipeAvailability(candidate, [
        pantryItem("garlic", "garlic cloves", "5", "cloves"),
      ]),
    ).toEqual({
      available: 1,
      total: 1,
      availableNames: ["Garlic"],
    });
  });
});

describe("calculateIngredientAvailability", () => {
  it("allocates shared stock once across repeated ingredients", () => {
    const candidate = recipe("repeat", [
      { name: "Eggs", quantity: "2", unit: null },
      { name: "Eggs", quantity: "2", unit: null },
    ]);
    expect(calculateIngredientAvailability(candidate, [pantryItem("eggs", "Eggs", "3", null)]))
      .toMatchObject([
        { index: 0, status: "full", availableQuantity: "3", remainingQuantity: "0" },
        { index: 1, status: "partial", availableQuantity: "1", remainingQuantity: "1" },
      ]);
  });

  it("converts compatible units and distinguishes missing from unknown amounts", () => {
    const candidate = recipe("units", [
      { name: "Flour", quantity: "1", unit: "kg" },
      { name: "Salt", quantity: "1", unit: "tsp" },
      { name: "Pepper", quantity: "to taste", unit: null },
      { name: "Beans", quantity: "1", unit: "cup" },
    ]);
    expect(calculateIngredientAvailability(candidate, [
      pantryItem("flour", "Flour", "500", "g"),
      pantryItem("beans", "Beans", "1", "can"),
    ])).toMatchObject([
      { status: "partial", availableQuantity: "1/2", remainingQuantity: "1/2" },
      { status: "missing", availableQuantity: "0", remainingQuantity: "1" },
      { status: "missing", availableQuantity: null, remainingQuantity: null },
      { status: "unknown", availableQuantity: "0", remainingQuantity: "1" },
    ]);
  });

  it("does not mark an unknown-size package as fully available", () => {
    const candidate = recipe("packages", [{
      name: "Black Beans", quantity: "1", unit: "can",
      packageQuantity: "15", packageUnit: "oz",
    }]);
    const rows = calculateIngredientAvailability(candidate, [
      pantryItem("beans", "Black Beans", "1", "can"),
    ]);
    expect(rows).toMatchObject([{ status: "unknown", availableQuantity: "0" }]);
  });
});

describe("calculateRecipeRecommendations", () => {
  it("ranks pantry-only matches by fewest missing ingredients, then coverage ratio", () => {
    const recipes = [
      recipe("wide", [
        { name: "Egg", quantity: "1", unit: null },
        { name: "Cheese", quantity: "1", unit: null },
        { name: "Bacon", quantity: "1", unit: null },
        { name: "Potato", quantity: "1", unit: null },
      ]),
      recipe("focused", [
        { name: "Egg", quantity: "1", unit: null },
        { name: "Toast", quantity: "1", unit: null },
      ]),
      recipe("best-ratio", [
        { name: "Egg", quantity: "1", unit: null },
        { name: "Cheese", quantity: "1", unit: null },
        { name: "Toast", quantity: "1", unit: null },
      ]),
    ];
    const pantry = [
      pantryItem("egg", "Egg", "1", null),
      pantryItem("cheese", "Cheese", "1", null),
    ];

    const recommendations = calculateRecipeRecommendations(
      recipes,
      pantry,
      [],
      new Set(),
    );

    expect(recommendations.map(({ recipe: item }) => item.id)).toEqual([
      "best-ratio",
      "focused",
      "wide",
    ]);
    expect(recommendations[0]).toMatchObject({
      pantryCoveredNames: ["Cheese", "Egg"],
      groceryOverlapNames: [],
      missingNames: ["Toast"],
      total: 3,
    });
  });

  it("uses visible grocery names without requiring selected recipes or matching units", () => {
    const recipes = [
      recipe("fewer-missing", [
        { name: "Tortilla", quantity: "4", unit: "large" },
        { name: "Cheese", quantity: "2", unit: "cups" },
        { name: "Salsa", quantity: "1", unit: "jar" },
      ]),
      recipe("more-overlap", [
        { name: "Egg", quantity: "2", unit: null },
        { name: "Tortilla", quantity: "2", unit: "small" },
        { name: "Bacon", quantity: "1", unit: "pack" },
        { name: "Potato", quantity: "2", unit: null },
        { name: "Onion", quantity: "1", unit: null },
      ]),
    ];

    const recommendations = calculateRecipeRecommendations(
      recipes,
      [],
      [groceryLine("egg", "EGG"), groceryLine("tortilla", " tortilla ")],
      new Set(),
    );

    expect(recommendations.map(({ recipe: item }) => item.id)).toEqual([
      "fewer-missing",
      "more-overlap",
    ]);
    expect(recommendations[0].groceryOverlapNames).toEqual(["Tortilla"]);
    expect(recommendations[1].groceryOverlapNames).toEqual(["Egg", "Tortilla"]);
  });

  it("classifies pantry coverage before duplicate grocery overlap", () => {
    const [recommendation] = calculateRecipeRecommendations(
      [
        recipe("combined", [
          { name: "Scallions", quantity: "2", unit: "bunch" },
          { name: "Rice", quantity: "1", unit: "cup" },
          { name: "Lime", quantity: "1", unit: null },
        ]),
      ],
      [pantryItem("onion", "Green onion", "2", "bunch")],
      [groceryLine("onion-line", "Scallion"), groceryLine("rice-line", "RICE")],
      new Set(),
    );

    expect(recommendation).toMatchObject({
      pantryCoveredNames: ["Green Onion"],
      groceryOverlapNames: ["Rice"],
      missingNames: ["Lime"],
      total: 3,
    });
  });

  it("matches grocery-friendly display names to recipe prep descriptors", () => {
    const [recommendation] = calculateRecipeRecommendations(
      [
        recipe("prep", [
          { name: "garlic, thinly sliced", quantity: "5", unit: "cloves" },
          { name: "Pasta", quantity: "1", unit: "lb" },
        ]),
      ],
      [],
      [
        {
          ...groceryLine("garlic-line", "garlic cloves"),
          unit: "cloves",
        },
      ],
      new Set(),
    );

    expect(recommendation).toMatchObject({
      groceryOverlapNames: ["Garlic"],
      missingNames: ["Pasta"],
      total: 2,
    });
  });

  it("excludes selected and zero-match recipes while returning every match", () => {
    const recommendations = calculateRecipeRecommendations(
      [
        recipe("selected", [{ name: "Egg", quantity: "1", unit: null }]),
        recipe("match-a", [{ name: "Egg", quantity: "2", unit: null }]),
        recipe("match-b", [{ name: "Egg", quantity: "3", unit: null }]),
        recipe("no-match", [{ name: "Flour", quantity: "1", unit: "cup" }]),
      ],
      [],
      [groceryLine("egg", "Egg")],
      new Set(["selected"]),
    );

    expect(recommendations.map(({ recipe: item }) => item.id)).toEqual([
      "match-a",
      "match-b",
    ]);
  });

  it("applies grocery, recipe-name, and recipe-id tie breakers deterministically", () => {
    const recommendations = calculateRecipeRecommendations(
      [
        {
          ...recipe("id-b", [
            { name: "Egg", quantity: "1", unit: null },
            { name: "Salt", quantity: "1", unit: null },
          ]),
          name: "Same",
        },
        {
          ...recipe("pantry", [
            { name: "Egg", quantity: "1", unit: null },
            { name: "Salt", quantity: "1", unit: null },
          ]),
          name: "A pantry match",
        },
        {
          ...recipe("id-a", [
            { name: "Egg", quantity: "1", unit: null },
            { name: "Salt", quantity: "1", unit: null },
          ]),
          name: "Same",
        },
        {
          ...recipe("named", [
            { name: "Egg", quantity: "2", unit: null },
            { name: "Salt", quantity: "1", unit: null },
          ]),
          name: "Before Same",
        },
      ],
      [pantryItem("egg", "Egg", "1", null)],
      [groceryLine("salt", "Salt"), groceryLine("egg", "Egg")],
      new Set(),
    );

    expect(recommendations.map(({ recipe: item }) => item.id)).toEqual([
      "named",
      "pantry",
      "id-a",
      "id-b",
    ]);
    expect(recommendations[0]).toMatchObject({
      pantryCoveredNames: [],
      groceryOverlapNames: ["Egg", "Salt"],
    });
  });

  it("returns no recommendations when pantry and visible lines have no overlap", () => {
    expect(
      calculateRecipeRecommendations(
        [recipe("bread", [{ name: "Flour", quantity: "2", unit: "cup" }])],
        [pantryItem("egg", "Egg", "12", null)],
        [groceryLine("milk", "Milk")],
        new Set(),
      ),
    ).toEqual([]);
  });
});

describe("structured ingredient coverage", () => {
  const recipeWithCan = recipe("beans", [
    {
      name: "Aldi's Black Beans, rinsed",
      normalizedName: "black beans",
      quantity: "1",
      unit: "can",
      packageQuantity: "15",
      packageUnit: "oz",
    },
  ]);

  it("counts unknown-size cans tentatively while preserving the recipe name", () => {
    const pantry = [{
      id: "kroger-beans",
      name: "Kroger's Black Beans",
      normalizedName: "black beans",
      quantity: "2",
      unit: "cans",
    }];

    expect(calculateRecipeAvailability(recipeWithCan, pantry)).toEqual({
      available: 1,
      total: 1,
      availableNames: ["Black Beans"],
      tentativeNames: ["Black Beans"],
    });
    expect(calculateGroceryLines([recipeWithCan], pantry, new Set())).toMatchObject([
      {
        name: "Black Beans",
        quantity: "1",
        unit: "can",
        calculation: "unresolved",
        coverage: "tentative",
        warning: expect.stringContaining("size is unknown"),
      },
    ]);
  });

  it("shows only the cans still unverified after known-size stock is applied", () => {
    const twoCanRecipe = recipe("two-cans", [
      {
        name: "Black Beans",
        normalizedName: "black beans",
        quantity: "2",
        unit: "cans",
        packageQuantity: "15",
        packageUnit: "oz",
      },
    ]);
    const pantry = [
      {
        id: "known-can",
        name: "Black Beans",
        normalizedName: "black beans",
        quantity: "1",
        unit: "can",
        packageQuantity: "15",
        packageUnit: "oz",
      },
      {
        id: "unknown-can",
        name: "Black Beans",
        normalizedName: "black beans",
        quantity: "1",
        unit: "can",
      },
    ];

    expect(calculateRecipeAvailability(twoCanRecipe, pantry)).toMatchObject({
      available: 1,
      tentativeNames: ["Black Beans"],
    });
    expect(calculateGroceryLines([twoCanRecipe], pantry, new Set())).toMatchObject([
      { quantity: "1", unit: "can", coverage: "tentative" },
    ]);
  });

  it("compares known package size to a loose weight in grams", () => {
    const pantry = [{
      id: "bulk-beans",
      name: "Black Beans",
      normalizedName: "black beans",
      quantity: "425.242846875",
      unit: "g",
    }];

    expect(calculateRecipeAvailability(recipeWithCan, pantry)).toEqual({
      available: 1,
      total: 1,
      availableNames: ["Black Beans"],
    });
    expect(calculateGroceryLines([recipeWithCan], pantry, new Set())).toEqual([]);
  });

  it("does not infer mass from an unknown can size", () => {
    const weightRecipe = recipe("weight", [
      { name: "Black Beans", normalizedName: "black beans", quantity: "15", unit: "oz" },
    ]);
    const pantry = [{
      id: "unknown-beans",
      name: "Black Beans",
      normalizedName: "black beans",
      quantity: "2",
      unit: "cans",
    }];

    expect(calculateRecipeAvailability(weightRecipe, pantry).available).toBe(0);
    expect(calculateGroceryLines([weightRecipe], pantry, new Set())).toMatchObject([
      { quantity: "15", unit: "oz", calculation: "computed" },
    ]);
  });

  it("keeps fluid volume separate from weight", () => {
    const pantry = [{
      id: "fluid-beans",
      name: "Black Beans",
      normalizedName: "black beans",
      quantity: "1",
      unit: "can",
      packageQuantity: "15",
      packageUnit: "fl oz",
    }];

    expect(calculateRecipeAvailability(recipeWithCan, pantry).available).toBe(0);
  });

  it("compares grams across differently sized packages", () => {
    const weightRecipe = recipe("beans-by-weight", [
      { name: "Black Beans", normalizedName: "black beans", quantity: "500", unit: "g" },
    ]);
    const pantry = [{
      id: "bags",
      name: "Black Beans",
      normalizedName: "black beans",
      quantity: "2",
      unit: "bags",
      packageQuantity: "400",
      packageUnit: "g",
    }];

    expect(calculateRecipeAvailability(weightRecipe, pantry).available).toBe(1);
    expect(calculateGroceryLines([weightRecipe], pantry, new Set())).toEqual([]);
  });

  it("does not use unknown bags as tentative coverage for a can", () => {
    const pantry = [{
      id: "unknown-bags",
      name: "Black Beans",
      normalizedName: "black beans",
      quantity: "2",
      unit: "bags",
    }];

    expect(calculateRecipeAvailability(recipeWithCan, pantry).available).toBe(0);
  });

  it("does not count a known can twice for separate count and mass requirements", () => {
    const mixedRecipe = recipe("mixed", [
      { name: "Black Beans", normalizedName: "black beans", quantity: "1", unit: "can" },
      { name: "Black Beans", normalizedName: "black beans", quantity: "15", unit: "oz" },
    ]);
    const pantry = [{
      id: "known-can",
      name: "Black Beans",
      normalizedName: "black beans",
      quantity: "1",
      unit: "can",
      packageQuantity: "15",
      packageUnit: "oz",
    }];

    expect(calculateRecipeAvailability(mixedRecipe, pantry).available).toBe(0);
    expect(calculateGroceryLines([mixedRecipe], pantry, new Set())).toMatchObject([
      { quantity: "1", unit: "can", calculation: "computed" },
    ]);
  });
});

describe("pantry stock in units that cannot be compared", () => {
  function linesFor(
    ingredient: { name: string; quantity: string | null; unit: string | null },
    pantry: Array<{ name: string; quantity: string | null; unit: string | null }>,
  ) {
    return calculateGroceryLines(
      [{ id: "recipe-1", name: "Recipe", ingredients: [ingredient] }],
      pantry.map((item, index) => ({ id: `pantry-${index}`, ...item })),
      new Set(),
    );
  }

  it.each([
    ["Farro", "1", "cup", "1", "kg", "1 kg"],
    ["Bulgur", "1/2", "cup", "500", "g", "500 g"],
    ["Cinnamon", "1", "tsp", "1", "jar", "1 jar"],
  ])("asks about %s instead of only saying to buy it", (name, quantity, unit, stockQuantity, stockUnit, expected) => {
    const lines = linesFor({ name, quantity, unit }, [{ name, quantity: stockQuantity, unit: stockUnit }]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ quantity, pantryCheck: expected });
  });

  it("subtracts comparable stock first and asks only about the rest", () => {
    const lines = linesFor({ name: "Farro", quantity: "1", unit: "cup" }, [
      { name: "Farro", quantity: "1/2", unit: "cup" },
      { name: "Farro", quantity: "1", unit: "kg" },
    ]);
    expect(lines[0]).toMatchObject({ quantity: "1/2", pantryCheck: "1 kg" });
  });

  it("compares weights with volumes, and heads with cloves, for known products", () => {
    expect(linesFor({ name: "Rice", quantity: "1", unit: "cup" }, [{ name: "Rice", quantity: "1", unit: "kg" }])).toEqual([]);
    expect(linesFor({ name: "Garlic", quantity: "8", unit: "cloves" }, [{ name: "Garlic", quantity: "1", unit: "bulb" }])).toEqual([]);
  });

  it.each([
    ["Red Cabbage", "1/2", null, "1", "head"],
    ["Red Cabbage", "4", "cups", "1", "head"],
    ["Napa Cabbage", "1", "head", "1", null],
    ["Fennel", "1/2", null, "1", "bulb"],
    ["Corn On The Cob", "4", null, "4", "ears"],
  ])("covers %s, %s %s, with %s %s", (name, quantity, unit, stockQuantity, stockUnit) => {
    expect(linesFor({ name, quantity, unit }, [{ name, quantity: stockQuantity, unit: stockUnit }])).toEqual([]);
  });

  it("still writes heads and ears the way recipes do", () => {
    expect(linesFor({ name: "Endive", quantity: "2", unit: "heads" }, [])[0]).toMatchObject({ quantity: "2", unit: "heads" });
    expect(linesFor({ name: "Corn", quantity: "4", unit: "ears" }, [{ name: "Corn", quantity: "1", unit: null }])[0])
      .toMatchObject({ quantity: "3", unit: "ears" });
  });

  it("asks when stock has no quantity or the recipe has no comparable amount", () => {
    expect(linesFor({ name: "Salt", quantity: "1", unit: "tsp" }, [
      { name: "Salt", quantity: null, unit: null },
    ])[0].pantryCheck).toBe("some");
    expect(linesFor({ name: "Salt", quantity: "to taste", unit: null }, [
      { name: "Salt", quantity: "500", unit: "g" },
    ])[0].pantryCheck).toBe("500 g");
  });

  it("does not ask about missing, used-up, or comparable stock", () => {
    const rice = { name: "Rice", quantity: "1", unit: "cup" };
    expect(linesFor(rice, [])[0]).not.toHaveProperty("pantryCheck");
    expect(linesFor(rice, [{ name: "Rice", quantity: "0", unit: "kg" }])[0]).not.toHaveProperty("pantryCheck");
    expect(linesFor(rice, [{ name: "Rice", quantity: "1/2", unit: "cup" }])[0]).not.toHaveProperty("pantryCheck");
    expect(linesFor(rice, [{ name: "Rice", quantity: "2", unit: "cups" }])).toEqual([]);
  });
});

describe("recipe list availability", () => {
  const candidate = recipe("soup", [
    { name: "Tomato", quantity: "2", unit: null },
    { name: "Onion", quantity: "1", unit: null },
    { name: "Rice", quantity: "1", unit: "cup" },
    { name: "Salt", quantity: "1", unit: "tsp" },
  ]);

  it("summarizes what is covered, needed, and unclear", () => {
    expect(summarizeRecipeAvailability(candidate, indexPantry([
      pantryItem("tomato", "Tomato", "2", null),
      pantryItem("rice", "Rice", null, null),
    ]))).toMatchObject({
      available: 1,
      total: 4,
      isReady: false,
      neededCount: 2,
      unknownCount: 1,
      needs: [{ name: "Onion", status: "missing" }, { name: "Rice", status: "unknown" }],
    });
  });

  it("is ready only when every ingredient is fully covered", () => {
    const pantry = indexPantry([
      pantryItem("tomato", "Tomato", "2", null),
      pantryItem("onion", "Onion", "1", null),
      pantryItem("rice", "Rice", "2", "cups"),
      pantryItem("salt", "Salt", "1", "tbsp"),
    ]);
    expect(summarizeRecipeAvailability(candidate, pantry)).toMatchObject({ isReady: true, needs: [] });
    expect(summarizeRecipeAvailability(recipe("empty", []), pantry).isReady).toBe(false);
  });

  it.each([null, "", "to taste"])("counts any stock when the recipe's amount is %j", (quantity) => {
    const eggs = recipe("eggs", [
      { name: "Eggs", quantity: "2", unit: null },
      { name: "Salt", quantity, unit: null },
    ]);
    const summary = (...salt: PantryItemForGroceryList[]) =>
      summarizeRecipeAvailability(eggs, indexPantry([pantryItem("eggs", "Eggs", "2", null), ...salt]));
    expect(summary(pantryItem("salt", "Salt", "1", "tsp"))).toMatchObject({ available: 2, total: 2, isReady: true });
    expect(summary(pantryItem("salt", "Salt", null, null))).toMatchObject({ available: 2, isReady: true });
    expect(summary(pantryItem("salt", "Salt", "0", "tsp"))).toMatchObject({ available: 1, isReady: false });
    expect(summary()).toMatchObject({ available: 1, isReady: false, needs: [{ name: "Salt", status: "missing" }] });
  });

  it("still needs the measured part when the rest is to taste", () => {
    const salted = recipe("salted", [
      { name: "Salt", quantity: "2", unit: "tsp" },
      { name: "Salt", quantity: "to taste", unit: null },
    ]);
    expect(summarizeRecipeAvailability(salted, indexPantry([pantryItem("salt", "Salt", "1", "tsp")])).isReady).toBe(false);
    expect(summarizeRecipeAvailability(salted, indexPantry([pantryItem("salt", "Salt", "2", "tsp")])).isReady).toBe(true);
  });

  it("does not ask for tap water, but does for sparkling water", () => {
    const withWater = (name: string) => summarizeRecipeAvailability(recipe("rice", [
      { name: "Rice", quantity: "1", unit: "cup" },
      { name, quantity: "2", unit: "cups" },
    ]), indexPantry([pantryItem("rice", "Rice", "1", "cup")]));
    expect(withWater("Water")).toMatchObject({ available: 1, total: 1, isReady: true });
    expect(withWater("Sparkling water")).toMatchObject({ available: 1, total: 2, isReady: false });
  });

  it("uses no stock up between recipes that share one pantry index", () => {
    const pantry = indexPantry([pantryItem("tomato", "Tomato", "2", null)]);
    const tomatoes = recipe("tomatoes", [{ name: "Tomato", quantity: "2", unit: null }]);
    expect(summarizeRecipeAvailability(tomatoes, pantry).isReady).toBe(true);
    expect(summarizeRecipeAvailability(tomatoes, pantry).isReady).toBe(true);
  });

  it("adds comparable pantry amounts together and keeps the rest apart", () => {
    const amounts = describePantryAmounts(indexPantry([
      pantryItem("a", "Scallion", "1", "bunch"),
      pantryItem("b", "Green onions", "2", "bunch"),
      pantryItem("c", "Green onion", null, null),
    ]));
    expect([...amounts.values()]).toEqual([["3 bunch", "quantity not set"]]);
  });
});
