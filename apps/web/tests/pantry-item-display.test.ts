import { describe, expect, it } from "vitest";

import { formatPantryItemDescription } from "@/lib/pantry-item-display";

describe("Pantry item description", () => {
  it("reads amount, details, and package size as one phrase", () => {
    expect(formatPantryItemDescription({
      name: "tomatoes",
      quantity: "2",
      unit: "cans",
      brand: "Aldi",
      modifiers: ["diced"],
      packageQuantity: "15",
      packageUnit: "oz",
    })).toBe("2 cans of Aldi diced tomatoes (15 oz each)");
  });

  it("does not repeat details already present in the name", () => {
    expect(formatPantryItemDescription({
      name: "Aldi diced tomatoes (15 oz)",
      quantity: "2",
      unit: "cans",
      brand: "Aldi",
      modifiers: ["diced"],
      packageQuantity: "15",
      packageUnit: "oz",
    })).toBe("2 cans of Aldi diced tomatoes (15 oz)");
  });

  it("does not repeat an amount already present in the name", () => {
    expect(formatPantryItemDescription({
      name: "1 can (15 oz) Aldi garbanzo beans",
      quantity: "1",
      unit: "can",
      brand: "Aldi",
      modifiers: [],
      packageQuantity: "15",
      packageUnit: "oz",
    })).toBe("1 can (15 oz) Aldi garbanzo beans");
  });
});
