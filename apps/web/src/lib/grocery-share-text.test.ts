import { groceryShareText, type GroceryItem } from "@pantry/shared/grocery";
import { describe, expect, it } from "vitest";

function item(values: Partial<GroceryItem> = {}): GroceryItem {
  return {
    lineKey: "ingredient-1", name: "Flour", baseQuantity: "2", baseUnit: "cups",
    quantityOverride: null, unitOverride: null, checked: false, dismissed: false, pantryItemId: null, ...values,
  };
}

describe("groceryShareText", () => {
  it("lists what is left to buy as plain lines under the list name", () => {
    expect(groceryShareText(" Weekly  shop ", [
      item(),
      item({ lineKey: "lime", name: "Lime", baseQuantity: "3", baseUnit: "" }),
      item({ lineKey: "salt", name: "Salt", baseQuantity: "", baseUnit: "" }),
      item({ lineKey: "milk", name: "Milk", quantityOverride: "1", unitOverride: "liter" }),
    ])).toBe("Weekly shop\n\nFlour: 2 cups\nLime: 3\nSalt\nMilk: 1 liter");
  });

  it("leaves out items already bought or removed", () => {
    expect(groceryShareText("Shop", [
      item({ lineKey: "a", name: "Eggs", checked: true }),
      item({ lineKey: "b", name: "Bread", dismissed: true }),
      item({ lineKey: "c", name: "Rice", baseQuantity: "1", baseUnit: "bag" }),
    ])).toBe("Shop\n\nRice: 1 bag");
  });
});
