import {
  groceryAmountOverride, groceryAmountText, groceryNeedText, groceryShareText, purchasedGroceryAmount, type GroceryItem,
} from "@pantry/shared/grocery";
import { describe, expect, it } from "vitest";

import { calculateGroceryLines, ingredientAmount } from "@/lib/grocery-list";
import { storeAmount } from "@/lib/store-amount";

function item(name: string, baseQuantity: string, baseUnit = "", values: Partial<GroceryItem> = {}): GroceryItem {
  const base = { lineKey: `recipe:${name}`, name, baseQuantity, baseUnit };
  const store = storeAmount({ ...base, ...values });
  return {
    ...base, quantityOverride: null, unitOverride: null, checked: false, dismissed: false, pantryItemId: null,
    ...(store ? { store } : {}), ...values,
  };
}

describe("what to buy", () => {
  it.each([
    ["All-Purpose Flour", "2 1/6", "cups", "1 bag (2 lb)", "2", "lb"],
    ["All-Purpose Flour", "10", "cups", "1 bag (5 lb)", "5", "lb"],
    ["All-Purpose Flour", "20", "cups", "3 bags (2 lb each)", "6", "lb"],
    ["All-Purpose Flour", "40", "cups", "3 bags (5 lb each)", "15", "lb"],
    ["Eggs", "60", "", "4 cartons (18 each)", "72", ""],
    ["Garlic", "21", "cloves", "2 heads", "2", "heads"],
    ["Garlic", "4", "cloves", "1 head", "1", "head"],
    ["Cilantro", "1/2 bunch + 5 Tbsp", "", "1 bunch", "1", "bunch"],
    ["Green Onion", "11", "", "2 bunches", "2", "bunches"],
    ["Chicken Stock", "1", "cup", "1 carton (32 fl oz)", "32", "fl oz"],
    ["Eggs", "2", "", "1 carton (12)", "12", ""],
    ["Lime Juice", "6", "Tbsp", "3 limes", "3", "limes"],
    ["Red Onion", "1/2", "", "1", "1", ""],
    ["Unsalted Butter", "1", "cup", "1 box (8 oz)", "8", "oz"],
  ])("rounds %s, %s %s, up to a store size", (name, quantity, unit, text, storeQuantity, storeUnit) => {
    expect(storeAmount(item(name, quantity, unit))).toEqual({ quantity: storeQuantity, unit: storeUnit, text });
  });

  it.each([
    ["Farro", "2 1/6", "cups", "2 1/4 cups"],
    ["Kohlrabi", "1/2", "", "1"],
    ["Black Beans", "1 1/2", "cans", "2 cans"],
    ["Asparagus", "1/2", "bunch", "1 bunch"],
    ["Farro", "7 1/3 oz + 1 1/5 cup", "", "8 oz + 1 1/4 cup"],
  ])("rounds an unknown product: %s, %s %s", (name, quantity, unit, text) => {
    expect(storeAmount(item(name, quantity, unit))?.text).toBe(text);
  });

  it.each([
    ["Boneless Pork Chops", "4", ""], ["Flat-Cut Beef Brisket", "1 1/2", "pound"], ["Black Beans", "1", "can"],
    ["Pepper", "to taste", ""], ["Mint", "1 bunch + a few leaves", ""], ["Flour", "", ""], ["Rice", "0", "cups"],
  ])("leaves %s, %j %s, as it is", (name, quantity, unit) => {
    expect(storeAmount(item(name, quantity, unit))).toBeUndefined();
  });

  it("only reminds the shopper to check a staple they need little of", () => {
    expect(storeAmount(item("Kosher Salt", "5 1/2", "tsp"))).toMatchObject({ isCheck: true });
    expect(storeAmount(item("Vegetable Oil", "3", "Tbsp"))).toMatchObject({ isCheck: true });
    expect(storeAmount(item("Vegetable Oil", "2", "cups"))).not.toHaveProperty("isCheck");
    expect(storeAmount(item("Chicken Stock", "1", "Tbsp"))).not.toHaveProperty("isCheck");
  });

  it("does not touch items the user typed in", () => {
    expect(storeAmount(item("Flour", "2 1/6", "cups", { lineKey: "custom:1" }))).toBeUndefined();
  });

  it("covers the recipe once the suggested amount is in the pantry", () => {
    for (const [name, quantity, unit] of [["Flour", "2 1/6", "cups"], ["Garlic", "21", "cloves"], ["Lime Juice", "6", "Tbsp"],
      ["Cilantro", "13", "Tbsp"], ["Eggs", "2", null], ["Gochujang", "1", "Tbsp"], ["Unsalted Butter", "3", "sticks"]] as const) {
      const recipes = [{ id: "r", name: "r", ingredients: [{ name, quantity, unit }] }];
      const { quantity: bought, unit: boughtUnit } = storeAmount(item(name, quantity, unit ?? ""))!;
      const pantry = [{ id: "p", name, quantity: bought, unit: boughtUnit || null }];
      expect([name, calculateGroceryLines(recipes, pantry, new Set())]).toEqual([name, []]);
    }
  });

  it("measures packages of a known product by weight or volume", () => {
    const bag = ingredientAmount({ name: "Flour", quantity: "1", unit: "bag", packageQuantity: "5", packageUnit: "lb" });
    expect(bag).toMatchObject({ normalizedUnit: "g", package: { unit: "bag" } });
  });
});

describe("showing what to buy", () => {
  it("puts the store amount first and the recipe amount second", () => {
    const flour = item("Flour", "2 1/6", "cups");
    expect(groceryAmountText(flour)).toBe("1 bag (2 lb)");
    expect(groceryNeedText(flour)).toBe("Need 2 1/6 cups");
    expect(purchasedGroceryAmount(flour)).toEqual({ quantity: "2", unit: "lb" });
  });

  it("does not explain a rounded count with another bare count", () => {
    const cabbage = item("Red Cabbage", "1/2");
    expect(groceryAmountText(cabbage)).toBe("1");
    expect(groceryNeedText(cabbage)).toBeUndefined();
  });

  it("says what to buy if a staple has run out", () => {
    const salt = item("Kosher Salt", "5 1/2", "tsp");
    expect(groceryAmountText(salt)).toBe("");
    expect(groceryNeedText(salt)).toBe("Check you have 5 1/2 tsp, or buy 1 box (3 lb)");
  });

  it("shares staples as something to check", () => {
    expect(groceryShareText("Shop", [item("Flour", "2 1/6", "cups"), item("Kosher Salt", "5 1/2", "tsp")]))
      .toBe("Shop\n\nFlour: 1 bag (2 lb)\nKosher Salt: check you have 5 1/2 tsp");
  });

  it("follows the user's own amount, and goes back when they enter the suggestion", () => {
    const flour = item("Flour", "2 1/6", "cups");
    const changed = { ...flour, ...groceryAmountOverride(flour, "5", "lb") };
    expect(changed).toMatchObject({ quantityOverride: "5", unitOverride: "lb" });
    expect(groceryAmountText(changed)).toBe("5 lb");
    expect(groceryNeedText(changed)).toBeUndefined();
    expect(purchasedGroceryAmount(changed)).toEqual({ quantity: "5", unit: "lb" });
    expect(groceryAmountOverride(changed, "2", "lb")).toEqual({ quantityOverride: null, unitOverride: null });
  });
});
