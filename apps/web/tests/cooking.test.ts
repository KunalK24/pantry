import { describe, expect, it } from "vitest";

import { calculateCookingPreview, isValidRemainingAmount, restorePantryAmount, type CookingPantryItem } from "@/lib/cooking";

type Ingredient = { name: string; quantity: string | null; unit: string | null; packageQuantity?: string; packageUnit?: string };

const ONE_BATCH = { numerator: BigInt(1), denominator: BigInt(1) };

function pantry(id: string, name: string, quantity: string | null, unit: string | null, extra: Partial<CookingPantryItem> = {}): CookingPantryItem {
  return { id, name, quantity, unit, expiresOn: null, ...extra };
}

function cook(ingredients: Ingredient[], items: CookingPantryItem[], multiplier = ONE_BATCH) {
  const { items: changed, missingNames } = calculateCookingPreview({ id: "recipe", name: "Dinner", ingredients }, items, multiplier);
  return {
    missingNames,
    left: Object.fromEntries(changed.map((item) => [item.pantryItemId, item.remaining && [item.remaining.quantity, item.remaining.unit]])),
  };
}

describe("calculateCookingPreview", () => {
  it("subtracts matching units and writes readable amounts", () => {
    expect(cook([
      { name: "Pasta", quantity: "100", unit: "g" },
      { name: "Rice", quantity: "300", unit: "g" },
      { name: "Flour", quantity: "250", unit: "g" },
      { name: "Milk", quantity: "1", unit: "cup" },
      { name: "Onion", quantity: "1/2", unit: null },
      { name: "Butter", quantity: "100", unit: "g" },
    ], [
      pantry("pasta", "Pasta", "500", "g"),
      pantry("rice", "Rice", "1", "kg"),
      pantry("flour", "Flour", "1", "kg"),
      pantry("milk", "Milk", "1", "l"),
      pantry("onion", "Onion", "4", null),
      pantry("butter", "Butter", "1", "lb"),
    ]).left).toEqual({
      pasta: ["400", "g"],
      rice: ["700", "g"],
      flour: ["3/4", "kg"],
      milk: ["763", "ml"],
      onion: ["3 1/2", null],
      butter: ["3/4", "lb"],
    });
  });

  it("scales by servings and stops at zero", () => {
    expect(cook([{ name: "Egg", quantity: "2", unit: null }, { name: "Oats", quantity: "50", unit: "g" }],
      [pantry("egg", "Egg", "3", null), pantry("oats", "Oats", "500", "g")],
      { numerator: BigInt(5), denominator: BigInt(2) }).left).toEqual({ egg: ["0", null], oats: ["375", "g"] });
  });

  it("uses the stock that expires first, then the next", () => {
    expect(cook([{ name: "Yogurt", quantity: "300", unit: "g" }], [
      pantry("undated", "Yogurt", "500", "g"),
      pantry("later", "Yogurt", "500", "g", { expiresOn: "2027-01-10" }),
      pantry("sooner", "Yogurt", "200", "g", { expiresOn: "2026-12-22" }),
    ]).left).toEqual({ sooner: ["0", "g"], later: ["400", "g"] });
  });

  it("counts packages when either side leaves out the package size", () => {
    expect(cook([
      { name: "Canned Tomatoes", quantity: "1", unit: "can", packageQuantity: "400", packageUnit: "g" },
      { name: "Chickpeas", quantity: "1", unit: "can" },
      { name: "Coconut Milk", quantity: "200", unit: "ml" },
    ], [
      pantry("tomatoes", "Canned Tomatoes", "2", "cans"),
      pantry("chickpeas", "Chickpeas", "3", "cans", { packageQuantity: "400", packageUnit: "g" }),
      pantry("coconut", "Coconut Milk", "2", "cans", { packageQuantity: "400", packageUnit: "ml" }),
    ]).left).toEqual({ tomatoes: ["1", "cans"], chickpeas: ["2", "cans"], coconut: ["1 1/2", "cans"] });
  });

  it("asks instead of guessing when amounts cannot be compared", () => {
    expect(cook([
      { name: "Garlic", quantity: "3", unit: "cloves" },
      { name: "Salt", quantity: null, unit: null },
      { name: "Cinnamon", quantity: "1", unit: "tsp" },
    ], [
      pantry("garlic", "Garlic", "1", "jar"),
      pantry("salt", "Salt", "1", "box"),
      pantry("cinnamon", "Cinnamon", null, null),
    ]).left).toEqual({ garlic: null, salt: null, cinnamon: null });
  });

  it("does not ask about other stock once the recipe is covered", () => {
    expect(cook([{ name: "Rice", quantity: "100", unit: "g" }],
      [pantry("bag", "Rice", "1", "bag"), pantry("loose", "Rice", "500", "g")]).left).toEqual({ loose: ["400", "g"] });
  });

  it("lists ingredients you do not have, ignoring water", () => {
    expect(cook([{ name: "Basil", quantity: "1", unit: "bunch" }, { name: "Water", quantity: "2", unit: "cups" }], []))
      .toEqual({ left: {}, missingNames: ["Basil"] });
  });

  it("takes cups out of a bag in pounds, and cloves out of heads", () => {
    expect(cook([{ name: "All-Purpose Flour", quantity: "3", unit: "cups" }, { name: "Garlic", quantity: "11", unit: "cloves" }],
      [pantry("flour", "Flour", "2", "lb"), pantry("garlic", "Garlic", "3", "heads")]).left)
      .toEqual({ flour: ["1 1/4", "lb"], garlic: ["2", "heads"] });
  });

  it("adds up an ingredient listed twice", () => {
    expect(cook([{ name: "Butter", quantity: "50", unit: "g" }, { name: "Butter", quantity: "25", unit: "g" }],
      [pantry("butter", "Butter", "250", "g")]).left).toEqual({ butter: ["175", "g"] });
  });
});

describe("isValidRemainingAmount", () => {
  it("accepts comparable amounts up to what was there", () => {
    const rice = pantry("rice", "Rice", "1", "kg");
    expect(isValidRemainingAmount(rice, { quantity: "700", unit: "g" })).toBe(true);
    expect(isValidRemainingAmount(rice, { quantity: "1", unit: "kg" })).toBe(true);
    expect(isValidRemainingAmount(rice, { quantity: "0", unit: null })).toBe(true);
    expect(isValidRemainingAmount(rice, { quantity: "2", unit: "kg" })).toBe(false);
    expect(isValidRemainingAmount(rice, { quantity: "1", unit: "cup" })).toBe(true);
    expect(isValidRemainingAmount(rice, { quantity: "6", unit: "cups" })).toBe(false);
    expect(isValidRemainingAmount(rice, { quantity: "1", unit: "bunch" })).toBe(false);
    expect(isValidRemainingAmount(rice, { quantity: "a bit", unit: "g" })).toBe(false);
  });
});

describe("restorePantryAmount", () => {
  const before = pantry("rice", "Rice", "1", "kg");
  const after = { quantity: "700", unit: "g" };

  it("returns the exact original when nothing else changed", () => {
    expect(restorePantryAmount({ ...before, ...after }, before, after)).toEqual({ quantity: "1", unit: "kg" });
  });

  it("gives back only what cooking used when the item changed since", () => {
    expect(restorePantryAmount({ ...before, quantity: "200", unit: "g" }, before, after)).toEqual({ quantity: "1/2", unit: "kg" });
  });

  it("gives up when the units no longer match", () => {
    expect(restorePantryAmount({ ...before, quantity: "1", unit: "bag" }, before, after)).toBeNull();
  });
});
